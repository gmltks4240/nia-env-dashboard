"""
출장(철도) Scope 3 분석 도구 — 재산정 · A 등급 검증 · 승차권 대조 표본

    python3 tools/scope3-trip/trip.py eval   <관내출장.xls> [--places 사전.json] [--dump 결과.csv] [--grade A] [--top 25]
    python3 tools/scope3-trip/trip.py verify <관내출장.xls> [--seed 7]
    python3 tools/scope3-trip/trip.py sample <관내출장.xls> --out 표본.csv [--n 30] [--seed 1] [--random]

세 기능이 모두 `js/trip-engine.js` 와 `js/trip-data.js` 를 그대로 브라우저에 넣고 돌린다.
화면·DB 를 거치지 않으므로 대시보드에 저장되는 값과 같은 코드로 같은 값이 나온다.

- **eval**   연도별 등급 분포·총 배출량·판정 근거별·라벨 우선순위. `--dump` 으로 행별 CSV
- **verify** "A 가 정말 A 인가" — 방문처 교차 · 장소 셔플 · 금액 흔들기 (설계서 2026-11-20 §2)
- **sample** 승차권 대조용 층화 표본. A 가 무너질 수 있는 자리마다 행을 배정한다

장소 사전(`--places`)은 비공개라 저장소에 없다. 주지 않으면 키워드 규칙만으로 산정한다.

화면 출력은 도시·금액·건수만 담는다. 원본 장소명은 verify 의 어긋난 방문처 예시에만 나온다.
`--dump`·`--out` 으로 나오는 CSV 에는 **원본 장소명과 파일첨부 ID 가 들어 있으니 커밋하지 않는다.**

2026-11-26: eval_trip.py · verify_trip.py · sample_trip.py 세 파일을 합쳤다.
셋이 엑셀 읽기·날짜 변환·엔진 띄우기를 각각 베껴 갖고 있어 엑셀 양식이 바뀔 때마다
세 곳을 고쳐야 했다(실제로 2026-11-23 에 그 문제가 났다). 경위는 docs/decisions/051-출장-분석도구-통합.md
"""
import argparse
import csv
import datetime
import pathlib
import random
import re
import sys
from collections import Counter, defaultdict

import xlrd
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent.parent

# 한 행을 산정하고, 등급·거리·배출량과 장소 판정을 함께 돌려준다
EVAL_JS = """([rows, pm]) => rows.map(r => {
    const x = classifyRail({ origin: r.origin, via: r.via, dest: r.dest, fare: r.fare, days: r.days, date: r.date, addr: r.addr, visit: r.visit, disc: r.disc || 0 }, window.__ref, pm);
    const oc = tripCities(r.origin, pm), dc = tripCities(r.dest, pm), vc = tripCities(r.via, pm);
    return { g: x.grade, label: x.gradeLabel, basis: x.basis || '', legs: x.legs, km: x.km, kg: x.kg,
             x14: !!x.x14, seenKey: x.seenKey || '',
             oc, dc, vc, seg: [...new Set([...oc, ...vc, ...dc])].sort(),
             overlap: oc.some(c => dc.includes(c)), visit: tripCities(r.visit || '', pm) };
})"""

# 수도권 지명 — 키워드 규칙이 '서울' 로 묶지만 실제 하차역이 서울역이 아닐 수 있다
METRO = ("과천", "인천", "판교", "일산", "성남", "여의도", "부천", "수원", "고양", "안양", "용인", "의정부")

# 케이스의 역과 실제로 타고 내린 역이 다를 수 있는 장소 이름 (--odd 가 쓴다).
#  METRO 외에 '자택'(어디인지 모름) · 경산(→대구) · 청주·오창(→세종) · 대덕·유성(→대전) 처럼
#  도시로는 묶이지만 실제 역이 케이스의 대표역과 다를 수 있는 것들.
ODD = METRO + ("분당", "잠실", "강남", "송파", "김포", "파주", "군포", "남양주", "하남", "의왕",
               "안산", "시흥", "평촌", "킨텍스", "자택", "경산", "청주", "오창", "대덕", "유성")

# 2026-11-30 승차권 대조(29행)에서 **맞다고 확인된** 교통비 — 다시 확인할 가치가 낮다.
#  docs/decisions/052 의 '확인된 것' 표가 근거다.
VERIFIED = {87000, 49600, 43500, 86200, 43100, 84800, 86900, 121200, 60900}
# 같은 대조에서 **틀린 것으로 드러난** 교통비 — 이미 고칠 대상이라 다시 확인할 필요가 없다.
#  43,000·43,300 은 두 구간 편도(유형 A) · 34,700 은 출발지 오기(유형 C).
KNOWN_WRONG = {43000, 43300, 34700}


# ───────────────────────── 공통 ─────────────────────────
def fare_of(v):
    """교통비 칸 → 숫자. js/trip-engine.js 의 tripFareOf 와 같은 규칙('87,000원' 도 읽는다)."""
    t = re.sub(r"[\s,원₩￦]", "", str(v))
    if t in ("", "-"):
        return 0.0
    try:
        return float(t)
    except ValueError:
        print(f"교통비를 읽지 못해 0 으로 둡니다: {t[:20]!r}", file=sys.stderr)
        return 0.0


def load_rail(xls):
    """관내출장 엑셀의 철도 행만 읽는다. 두 양식(번호 칸 있음/없음) 모두 읽는다."""
    out = []
    for sh in xlrd.open_workbook(xls).sheets():
        if sh.nrows < 4:
            continue
        top = [str(v).strip() for v in sh.row_values(1)]
        sub = [str(v).strip() for v in sh.row_values(2)]
        name = [a or b for a, b in zip(top, sub)]
        if "교통편" not in name or "교통비" not in name:
            continue
        pos = lambda k: name.index(k) if k in name else -1
        iS = sub.index("출장시작일") if "출장시작일" in sub else pos("출장시간")
        # 출장 일수는 '일' 칸 → 없거나 비면 시작일·종료일로 계산 → 그래도 없으면 None.
        #  js/trip-engine.js 의 tripParseSheet 와 같은 규칙이어야 한다. 일수는 왕복 n회 판정에 쓰여
        #  거리를 바꾸므로, 어긋나면 총 배출량이 달라진다(2026-11-26 통합 때 실제로 2.4t 어긋났다)
        iE = sub.index("출장종료일") if "출장종료일" in sub else pos("출장종료일")
        iDay = name.index("일") if "일" in name else (sub.index("일") if "일" in sub else pos("출장일수"))
        c = {k: pos(k) for k in ("교통편", "출발지", "경유지", "목적지", "교통비", "방문처",
                                 "부서명", "직위", "파일첨부", "출장목적",
                                 "주소(참고용)", "사번(가명)")}
        year = sh.name.strip() if sh.name.strip().isdigit() else ""
        xl = lambda v: (datetime.date(1899, 12, 30) + datetime.timedelta(days=int(v))).isoformat() if isinstance(v, float) and v > 20000 else ""
        for r in range(3, sh.nrows):
            v = sh.row_values(r)
            if str(v[c["교통편"]]).strip() != "철도운임":
                continue
            g = lambda k: str(v[c[k]]).strip() if c[k] >= 0 else ""
            date = xl(v[iS]) if iS >= 0 else ""
            dn = str(v[iDay]).strip() if iDay >= 0 else ""
            days = None
            if dn:
                try:
                    days = int(float(dn)) if float(dn) >= 1 else None
                except ValueError:
                    days = None
            if days is None and iE >= 0 and date:
                end = xl(v[iE])
                if end:
                    span = (datetime.date.fromisoformat(end) - datetime.date.fromisoformat(date)).days + 1
                    days = span if span >= 1 else None
            out.append({
                "sheet": sh.name, "row": r + 1, "year": year or date[:4],
                "origin": g("출발지"), "via": g("경유지"), "dest": g("목적지"),
                "fare": fare_of(v[c["교통비"]]), "visit": g("방문처"), "dept": g("부서명"),
                "pos": g("직위"), "att": g("파일첨부"), "purpose": g("출장목적"), "date": date,
                "days": days,
                #  2026-12-04 양식: 사번(가명)·주소(참고용) 가 들어왔다. 주소는 '자택' 류를 푸는 데 쓰고(엔진),
                #   사번(가명)은 사람별 집계에 쓴다. 둘 다 출력 CSV·커밋에는 넣지 않는다(docs/decisions/068)
                "addr": g("주소(참고용)"), "pid": g("사번(가명)"),
            })
    assert out, "철도운임 행을 찾지 못했습니다 (머리글에 출발지·목적지·교통편·교통비가 있어야 합니다)"
    return out


class Engine:
    """js/trip-data.js + js/trip-engine.js 를 올린 브라우저 한 장"""

    def __init__(self, pw, place_map):
        self.br = pw.chromium.launch()
        self.page = self.br.new_page()
        self.page.set_content("<!doctype html><title>trip</title>")
        self.page.add_script_tag(content=(ROOT / "js" / "trip-data.js").read_text(encoding="utf-8"))
        self.page.add_script_tag(content=(ROOT / "js" / "trip-engine.js").read_text(encoding="utf-8")
                                 + "\nwindow.__ref = tripBuildRef(window.TRIP_REF, window.TRIP_FARE);")
        self.pm = place_map

    def run(self, rows):
        out = []
        for k in range(0, len(rows), 8000):
            out += self.page.evaluate(EVAL_JS, [rows[k:k + 8000], self.pm])
        return out

    def close(self):
        self.br.close()


def kgt(rs, key="kg"):
    return sum(r[key] for r in rs) / 1000


def dump_csv(path, rows, res, only=None):
    """행별 결과 CSV — 원본 장소명·첨부 ID 포함. 커밋하지 말 것"""
    pair = [(a, b) for a, b in zip(rows, res) if not only or b["g"] == only]
    with open(path, "w", encoding="utf-8-sig", newline="") as fh:
        w = csv.writer(fh)
        w.writerow(["연도", "날짜", "부서명", "직위", "출발지", "경유지", "목적지", "방문처", "교통비", "출장일수", "출장목적",
                    "등급", "판정", "근거", "구간수", "거리km", "배출kgCO2eq",
                    "출발도시", "목적도시", "특실×1.4산식", "파일첨부"])
        for r, o in pair:
            w.writerow([r["year"], r["date"], r["dept"], r["pos"], r["origin"], r["via"], r["dest"], r["visit"],
                        int(r["fare"]), r["days"], r["purpose"],
                        o["g"], o["label"], o["basis"], o["legs"], o["km"], o["kg"],
                        "+".join(o["oc"]), "+".join(o["dc"]), "예" if o["x14"] else "", r["att"]])
    print(f"\n행별 CSV {len(pair):,}행 → {path}  (원본 장소명·첨부 ID 포함 · 커밋하지 말 것)")


# ───────────────────────── eval ─────────────────────────
def cmd_eval(a, rows, eng):
    res = eng.run(rows)
    calc = [o for o in res if o["g"] != "제외"]
    print(f"\n철도 {len(rows):,}행 (산정 {len(calc):,} · 제외 {len(res) - len(calc):,})")

    print("\n== 연도별 ==")
    print(f"{'연도':>6} {'산정':>8} {'A':>8} {'B':>8} {'C':>8} {'D':>8} {'A%':>6} {'만km':>9} {'tCO2e':>8}")
    tot = Counter()
    for y in sorted({r["year"] for r, o in zip(rows, res) if o["g"] != "제외"}):
        g = [o for r, o in zip(rows, res) if o["g"] != "제외" and r["year"] == y]
        c = Counter(o["g"] for o in g)
        km, kg = sum(o["km"] for o in g), kgt(g)
        print(f"{y:>6} {len(g):>8,} {c['A']:>8,} {c['B']:>8,} {c['C']:>8,} {c['D']:>8,}"
              f" {c['A'] / len(g) * 100:>5.1f}% {km / 1e4:>9,.1f} {kg:>8.1f}")
        tot += c
        tot["n"] += len(g); tot["km"] += km
    kg_all = kgt(calc)
    print(f"{'합계':>6} {tot['n']:>8,} {tot['A']:>8,} {tot['B']:>8,} {tot['C']:>8,} {tot['D']:>8,}"
          f" {tot['A'] / tot['n'] * 100:>5.1f}% {tot['km'] / 1e4:>9,.1f} {kg_all:>8.1f}")
    print(f"\n확정(A) {tot['A'] / tot['n'] * 100:.1f}% · 추정(B·C·D) {(tot['n'] - tot['A']) / tot['n'] * 100:.1f}%"
          f" · 총 배출량 {kg_all:.1f} tCO2e")

    print("\n== 판정 근거별 ==")
    for label, n in Counter(o["label"] for o in calc).most_common():
        print(f"{n:>8,}  {label}")
    x14 = [o for o in calc if o["x14"]]
    print(f"\n×1.4 산식 특실(A 아님): {len(x14):,}행 · {kgt(x14):.1f} tCO2e")

    # ── 산정 경계 밖 — 미기록 이동 (docs/decisions/055) ──
    #  산정 대상은 '교통비가 기록된 이동' 이다. 왕복했으나 한쪽 편만 적은 행은 경계 밖이고,
    #  그 규모를 **매번 함께 내야** 한다. 이 한 줄이 빠지면 055 의 선택이 정직하지 않게 된다.
    one = [o for o in calc if o["legs"] == 1]
    print(f"\n== 산정 경계 (docs/decisions/055) ==")
    print(f"산정 대상은 '교통비가 기록된 이동' 이다. 편도로 기록된 {len(one):,}행 · {kgt(one):.1f} t"
          f" ({kgt(one) / kg_all * 100:.1f}%) 에는")
    print(f"왕복했으나 한쪽 편만 적은 행이 섞여 있을 수 있다 — 그만큼이 **미기록 이동의 상한**이다.")
    print(f"승차권 표본(편도 6행 중 2행이 실제 왕복)을 적용하면 약 {kgt(one) / 3:.1f} t 로 추정된다.")
    print(f"공시 문구에 이 수치를 반드시 함께 적는다.")

    ov = [o for o in calc if o["overlap"]]
    print(f"\n== 출발·목적에 같은 도시가 있는 행 ==\n{len(ov):,}행 · 편도로 봄 {kgt(ov):.1f} tCO2e"
          f" · 왕복이었다면 {kgt(ov) * 2:.1f} tCO2e (차이 {kgt(ov):+.1f} t, 총량의 {kgt(ov) / kg_all * 100:.1f}%)")

    need = [o for o in calc if o["g"] != "A"]
    key = lambda o: ("+".join(o["seg"]) or "미확정", int(o["km"] * 0) + 0)   # 자리 맞춤용 (아래에서 교통비로 다시 묶는다)
    combos, kg_by = Counter(), defaultdict(float)
    for r, o in zip(rows, res):
        if o["g"] in ("제외", "A"):
            continue
        k = ("+".join(o["seg"]) or "미확정", int(r["fare"]))
        combos[k] += 1
        kg_by[k] += o["kg"] / 1000
    print(f"\n== 라벨 대상 (A 아닌 행) ==\n{len(need):,}행 · 조합 {len(combos):,}가지 · {kgt(need):.1f} tCO2e")
    print(f"\n건수 상위 {a.top}가지 (도시 집합 · 교통비 · 건수 · tCO2e)")
    for (cities, fare), n in combos.most_common(a.top):
        print(f"{n:>7,}  {fare:>9,}원  {kg_by[(cities, fare)]:>7.1f} t  {cities}")

    if a.dump:
        dump_csv(a.dump, rows, res, a.grade)


# ──────────────────────── verify ────────────────────────
def cmd_verify(a, rows, eng):
    base = eng.run(rows)
    A = [i for i, o in enumerate(base) if o["g"] == "A"]
    calc = [o for o in base if o["g"] != "제외"]
    print(f"\n철도 {len(rows):,}행 · 산정 {len(calc):,} · A {len(A):,} ({len(A) / len(calc) * 100:.1f}%)")
    print("\n정답(실제 이동 기록)이 없어 A 를 확률로 검증할 수는 없다(설계서 2026-11-20 §2).")
    print("아래 셋은 '틀렸다는 증거가 있는지'를 찾는 것이다. 진짜 검증은 승차권(파일첨부) 표본 대조뿐이다.")

    withv = [i for i in A if base[i]["visit"]]
    bad = [i for i in withv if not set(base[i]["visit"]) & set(base[i]["seg"])]
    print("\n[1] 방문처 교차 — 엔진이 쓰지 않는 독립 증거")
    if not withv:
        print("    방문처 칸이 없어 건너뜀")
    else:
        print(f"    방문처가 도시로 풀리는 A 행 {len(withv):,} · 구간과 어긋남 {len(bad):,} ({len(bad) / len(withv) * 100:.2f}%)")
        print("    어긋난 예시 (방문처 → 그 도시 vs 산정 구간) — 회사 이름이 지명과 같은 경우가 섞여 있다:")
        for (v, vc, seg), n in Counter((rows[i]["visit"], "+".join(base[i]["visit"]), "+".join(base[i]["seg"])) for i in bad).most_common(10):
            print(f"      {n:>4,}  {v[:28]:<28} → {vc:<10} vs {seg}")

    random.seed(a.seed)
    idx = list(range(len(rows)))
    random.shuffle(idx)
    srows = [{**rows[i], "origin": rows[j]["origin"], "via": rows[j]["via"], "dest": rows[j]["dest"]}
             for i, j in enumerate(idx)]
    sout = eng.run(srows)
    chg = [i for i in range(len(rows)) if base[i]["g"] != "제외" and base[i]["seg"] != sout[i]["seg"]]
    ba = sum(1 for i in chg if base[i]["g"] == "A")
    sa = sum(1 for i in chg if sout[i]["g"] == "A")
    print(f"\n[2] 장소 셔플 (씨앗 {a.seed}) — 도시쌍이 실제로 바뀐 {len(chg):,}행만")
    print(f"    원래 장소 A {ba / len(chg) * 100:.1f}%  →  섞은 장소 A {sa / len(chg) * 100:.1f}%"
          f"  (떨어진 폭 {(ba - sa) / len(chg) * 100:.1f}%p)")
    print(f"    남은 {sa / len(chg) * 100:.1f}% = 장소가 틀렸을 때 금액이 우연히 맞을 확률(과녁 넓이)")

    print(f"\n[3] 금액 흔들기 — A {len(A):,}행")
    print(f"    {'흔든 금액':>10}{'A 유지':>10}{'거리 같음':>11}{'거리 다름':>11}{'횟수 다름':>11}")
    for d in (100, -100, 500, -500, 1000, -1000):
        o = eng.run([{**rows[i], "fare": rows[i]["fare"] + d} for i in A])
        keep = [(base[i], x) for i, x in zip(A, o) if x["g"] == "A"]
        same = sum(1 for b, x in keep if abs(b["km"] - x["km"]) < 0.05)
        legs = sum(1 for b, x in keep if b["legs"] != x["legs"])
        print(f"    {d:>+9,}원{len(keep):>10,}{same:>11,}{len(keep) - same:>11,}{legs:>11,}"
              f"   거리 바뀜 {(len(keep) - same) / len(A) * 100:>4.1f}% of A")
    print("\n거리가 바뀌는 행 = 교통비가 100원만 달라도 배출량이 달라지는 행. 이 비율이 A 의 취약점이다.")


# ──────────────────────── sample ────────────────────────
def cmd_sample(a, rows, eng):
    base = eng.run(rows)
    A = [i for i, o in enumerate(base) if o["g"] == "A"]
    pert = eng.run([{**rows[i], "fare": rows[i]["fare"] + 100} for i in A])
    km_moves = {i for i, x in zip(A, pert) if x["g"] == "A" and abs(x["km"] - base[i]["km"]) >= 0.05}
    leg_moves = {i for i, x in zip(A, pert) if x["g"] == "A" and x["legs"] != base[i]["legs"]}

    rnd = random.Random(a.seed)
    picked, used = [], set()

    def take(n, why, check, pool):
        pool = [i for i in pool if i not in used]
        rnd.shuffle(pool)
        for i in pool[:max(0, n)]:
            used.add(i)
            picked.append((i, why, check))

    #  같은 케이스 안에서는 **첨부가 있는 2026년 행**을 고른다 — 사용자가 출장 시스템에서 찾기 편하다(2026-11-30 요청).
    #   2026년만 보고 고르면 첨부 없는 행이 뽑혀(첨부율이 해마다 다르다) 오히려 찾기 어려워진다 —
    #   그래서 첨부 유무를 먼저, 2026년을 다음으로 본다.
    #  2026-12-02 사용자 요청: 같은 금액이면 **2026-07 이후** 행을 쓴다(출장 시스템에서 찾기 쉽다).
    #   없으면 기존 순서(2026년 → 최근 연도 → 이른 날짜)로 내려간다 — "안 되는 건 기존 거 해도 된다".
    def pick_row(pool):
        return sorted(pool, key=lambda i: (not rows[i]["att"], (rows[i]["date"] or "") < "2026-07-01",
                                           rows[i]["year"] != "2026",
                                           -int(rows[i]["year"] or 0), rows[i]["date"]))[0]

    if a.stations:
        #  2026-12-01: A 가 아닌 11,615행의 **44%(약 5,050행)** 가 한 가지 원인이다 —
        #   대구↔서울권 왕복 금액이 서울역(286.7km)·수서역(269.2km)·광명역(264.7km) 조합으로 여러 가지로 읽히고,
        #   세 역의 거리 차가 8% 라 A 조건 ③(2% 이내로 유일)을 넘긴다. 금액만으로는 역을 정할 수 없다.
        #  **같은 금액 = 같은 조합**이므로 승차권 한 장이 그 금액의 모든 행을 확정한다.
        #   그래서 '건수 큰 금액부터 한 행씩' 이 가장 가치가 높다. docs/decisions/060 뒤 다음 작업.
        #  2026-12-02: 라벨은 **기간별**로 붙는다(통합 전/후 운임표가 다르다 · docs/decisions/061).
        #   그래서 같은 금액이라도 기간이 다르면 다른 케이스다 — (교통비, 기간)으로 묶는다.
        #   도시가 둘 다 풀린 행만 본다(장소 문제는 사전으로 풀 일이고 승차권으로 풀 일이 아니다).
        amb = [i for i, o in enumerate(base)
               if o["g"] not in ("A", "제외") and rows[i]["fare"] > 0
               and o.get("oc") and o.get("dc") and o["oc"] != o["dc"]
               and rows[i]["fare"] not in VERIFIED]
        per = lambda i: "후" if str(rows[i]["date"]) >= "2026-09-01" else "전"
        byf = defaultdict(list)
        for i in amb:
            byf[(rows[i]["fare"], per(i))].append(i)
        for (fare, pp), pool in sorted(byf.items(), key=lambda kv: (-len(kv[1]), kv[0]))[:a.n]:
            i = pick_row(pool)
            used.add(i)
            picked.append((i, f"구간 미확정 — {pp}({'2026-09-01 이후' if pp == '후' else '통합 전'}) {fare:,}원 {len(pool):,}행을 대표",
                           "실제로 어느 역에서 어느 역까지였나 (편도마다)"))
        print(f"\n구간이 확정되지 않은 행(A·제외 빼고) {len(amb):,}행 · (금액,기간) {len(byf):,}가지에서 {len(picked)}가지를 뽑았다.")
        cov = sum(len(byf[(rows[i]['fare'], per(i))]) for i, _, _ in picked)
        print(f"  이 {len(picked)}장이 확정하는 행 = {cov:,}행 (대상 전체의 {cov/max(1,len(amb))*100:.0f}%)")
        print("  같은 금액은 같은 조합이므로 한 장이 그 금액 전체를 확정한다.")
    elif a.best:
        #  '가치' 를 두 가지로 본다 (2026-11-30 사용자 요청: 제일 가치 높은 것만 30개):
        #   ① 커버리지 — 케이스 하나를 확인하면 그 케이스의 모든 행에서 엔진 규칙이 확인된다. 건수가 클수록 가치가 크다
        #   ② 위험 — 같은 케이스에 섞여 든 '다른 역'(판교·과천·자택·경산 등)은 거리가 달라질 수 있다. 틀릴 확률이 높다
        #  이미 승차권으로 확인된 교통비(VERIFIED)와 이미 틀린 걸 아는 교통비(KNOWN_WRONG)는 **뺀다** — 재확인 가치가 없다.
        #  둘을 순위로 섞지 않고 20 + 10 으로 나눈다. 건수 규모가 10배 이상 달라(케이스 수백 ~ 어긋난 조합 수십)
        #  한 줄로 순위를 매기면 어긋난 장소가 하나도 안 들어온다.
        n_case = round(a.n * 2 / 3)
        cases = defaultdict(list)
        for i in A:
            if rows[i]["fare"] in VERIFIED or rows[i]["fare"] in KNOWN_WRONG:
                continue
            cases[base[i]["basis"]].append(i)
        order = sorted(cases, key=lambda k: -len(cases[k]))
        cov = 0
        for k in order[:n_case]:
            pool = cases[k]
            i = pick_row(pool)
            used.add(i)
            picked.append((i, f"① 커버리지 — 이 케이스의 A 행 {len(pool):,}개를 대표", "산정 결과가 승차권과 맞는지"))
            cov += len(pool)

        big = {k for k, _ in Counter(base[i]["basis"] for i in A).most_common(a.cases_top)}
        groups = defaultdict(list)
        for i in A:
            if i in used or base[i]["basis"] not in big:
                continue
            r = rows[i]
            if not any(k in t for t in (r["origin"], r["via"], r["dest"]) if t for k in ODD):
                continue
            groups[(base[i]["basis"], r["origin"], r["via"], r["dest"])].append(i)
        cov2 = 0
        for k in sorted(groups, key=lambda k: -len(groups[k]))[:a.n - len(picked)]:
            pool = groups[k]
            i = pick_row(pool)
            used.add(i)
            picked.append((i, f"② 위험 — 상위 케이스에 섞여 든 다른 역 (같은 조합 {len(pool):,}행)",
                           "실제 타고 내린 역이 어디인가 (거리가 달라질 수 있다)"))
            cov2 += len(pool)
        y26 = sum(1 for i, _, _ in picked if rows[i]["year"] == "2026")
        print(f"\n가치 높은 {len(picked)}행을 추렸다 (이미 확인된 교통비 {len(VERIFIED)}가지와 이미 틀린 {len(KNOWN_WRONG)}가지는 제외).")
        print(f"  ① 커버리지 {n_case}개 케이스 → A 행 {cov:,}개 ({cov / len(A) * 100:.1f}%) 에서 엔진 규칙이 확인된다")
        print(f"  ② 위험 {len(picked) - n_case}개 조합 → 상위 케이스에 섞여 든 다른 역 {cov2:,}행")
        print(f"  2026년 행 {y26}/{len(picked)} — 같은 케이스에서는 2026년 건을 골랐다")
    elif a.odd:
        #  --cases 로 케이스를 확인하면 '엔진이 이 금액을 이렇게 해석하는 것이 타당한가' 가 확인된다.
        #   남는 구멍은 **같은 케이스 안에서 장소 원문이 그 구간과 어긋나는 행**이다 (2026-11-30 사용자 지적):
        #   목적지가 '판교'·'과천'·'일산' 이면 키워드 규칙이 서울로 묶지만 실제 하차역은 서울역이 아닐 수 있고,
        #   '자택'·'경산' 은 출발역이 동대구가 아닐 수 있다. 거리가 달라지므로 따로 확인해야 한다.
        big = [k for k, _ in Counter(base[i]["basis"] for i in A).most_common(a.cases_top)]
        bigset = set(big)
        groups = defaultdict(list)
        for i in A:
            if base[i]["basis"] not in bigset:
                continue
            r = rows[i]
            if not any(k in t for t in (r["origin"], r["via"], r["dest"]) if t for k in ODD):
                continue
            groups[(base[i]["basis"], r["origin"], r["via"], r["dest"])].append(i)
        order = sorted(groups, key=lambda k: -len(groups[k]))
        covered = 0
        for k in order[:a.n]:
            pool = groups[k]
            i = pool[0]
            used.add(i)
            picked.append((i, f"상위 케이스 안의 어긋난 장소 — 같은 조합 {len(pool):,}행",
                           "실제 타고 내린 역이 어디인가 (거리가 달라질 수 있다)"))
            covered += len(pool)
        tot = sum(len(v) for v in groups.values())
        print(f"\n상위 {a.cases_top}개 케이스 안에서 장소 원문이 그 구간과 어긋날 수 있는 행: {tot:,}행 · {len(groups):,}조합")
        print(f"그중 건수 많은 {min(a.n, len(order))}조합을 뽑았다 — 대표하는 행 {covered:,} ({covered / max(tot, 1) * 100:.1f}% of 어긋난 행)")
        print("--cases 가 '엔진 규칙' 을 확인한다면, 이 표본은 '그 케이스에 섞여 든 다른 역' 을 확인한다.")
    elif a.distinct or a.cases:
        #  '케이스' = 판정 근거(구간·좌석·횟수·할인이 다 들어간 설명).
        #   엔진은 결정적이라 **같은 케이스는 같은 거리·같은 등급**이 된다. 그래서 케이스 하나를 확인하면
        #   그 케이스의 모든 행에 대해 '엔진 규칙이 맞는가' 가 확인된다 (2026-11-30 사용자 지적).
        #   --cases 는 건수 많은 케이스부터 뽑아 적은 수로 많은 행을 덮는다. --distinct 는 무작위로 뽑아
        #   흔치 않은 계산 방식까지 넓게 본다.
        #   한계: 케이스로 확인되는 것은 **엔진 규칙**이다. 기록 자체의 문제(왕복인데 편도만 적음,
        #   출발지 오기)는 같은 케이스 안에서도 행마다 달라 이 표본으로는 잡히지 않는다 —
        #   그 부분은 산정 경계(docs/decisions/055)로 다루거나 --random 표본이 필요하다.
        cases = defaultdict(list)
        for i in A:
            cases[base[i]["basis"]].append(i)
        keys = sorted(cases, key=lambda k: -len(cases[k])) if a.cases else list(cases)
        if not a.cases:
            rnd.shuffle(keys)
        covered = 0
        for k in keys[:a.n]:
            pool = cases[k]
            i = pool[0] if a.cases else rnd.choice(pool)
            used.add(i)
            picked.append((i, f"케이스 — 이 설명의 A 행 {len(pool):,}개를 대표", "산정 결과가 승차권과 맞는지"))
            covered += len(pool)
        how = "건수 많은 순으로" if a.cases else "무작위로"
        print(f"\nA 의 케이스(판정 근거) {len(keys):,}가지 중 {min(a.n, len(keys))}가지를 {how} 뽑았다.")
        print(f"뽑힌 케이스가 대표하는 A 행: {covered:,} / {len(A):,} (**{covered / len(A) * 100:.1f}%**)")
        print("엔진은 결정적이라 같은 케이스는 같은 거리·등급이 된다 — 한 행을 확인하면 그 케이스 전체의")
        print("'엔진 규칙이 맞는가' 가 확인된다. 다만 기록 자체의 문제(왕복인데 편도만 적음 등)는")
        print("같은 케이스 안에서도 행마다 달라 이 표본으로는 잡히지 않는다.")
    elif a.random:
        take(a.n, "무작위", "산정 결과가 승차권과 맞는지", list(A))
    else:
        fare_of = lambda f: [i for i in A if abs(rows[i]["fare"] - f) < 1]
        take(5, "최대 덩어리 87,000원 (A 배출량의 약 1/3)", "정말 왕복 1회인가 · 1인분인가", fare_of(87000))
        take(3, "둘째 덩어리 49,600원 (대구↔오송 왕복)", "정말 왕복 1회인가 · 오송에서 내렸는가", fare_of(49600))
        take(3, "43,500원 편도", "편도가 맞는가 (돌아온 교통비가 따로 있는가)", fare_of(43500))
        take(4, "교통비 100원 차이로 거리가 달라지는 행", "교통비가 정확한가 · 구간이 맞는가", sorted(km_moves))
        take(2, "교통비 100원 차이로 편도↔왕복이 뒤집히는 행", "횟수가 맞는가 (거리가 2배 달라진다)", sorted(leg_moves))
        take(3, "방문처가 산정 구간과 어긋난 행", "어디까지 열차로 갔는가",
             [i for i in A if base[i]["visit"] and not set(base[i]["visit"]) & set(base[i]["seg"])])
        take(3, "수도권 지명을 '서울'로 묶은 행", "실제 하차역이 어디인가 (서울역·광명·수서 등)",
             [i for i in A if any(k in rows[i]["origin"] or k in rows[i]["dest"] for k in METRO)])
        take(2, "운임표 특실로 본 행", "정말 특실인가", [i for i in A if "특실" in base[i]["label"]])
        take(2, "입석·자유석으로 본 행", "정말 입석·자유석인가", [i for i in A if "좌석 종류" in base[i]["label"]])
        take(2, "경유지로 목적 도시를 잡은 행", "열차는 경유지까지만 탔는가",
             [i for i in A if base[i]["vc"] and not base[i]["dc"]])
        take(1, "사용자 확인 라벨로 A 가 된 행", "라벨 설명이 맞는가", [i for i in A if "사용자 확인" in base[i]["label"]])
        take(a.n - len(picked), "할증·정차역 할인에서 파생된 금액", "교통비가 정확한가",
             [i for i in A if "할증/정차역" in base[i]["label"]])
        take(a.n - len(picked), "보충 (무작위)", "산정 결과가 승차권과 맞는지", list(A))

    with open(a.out, "w", encoding="utf-8-sig", newline="") as fh:
        w = csv.writer(fh)
        w.writerow(["번호", "확인 목적", "확인할 것",
                    "날짜", "부서명", "직위", "출발지", "경유지", "목적지", "방문처", "교통비", "출장일수", "출장목적", "파일첨부",
                    "[산정] 등급", "[산정] 판정", "[산정] 근거", "[산정] 구간수", "[산정] 거리km", "[산정] 배출kgCO2eq",
                    "▶ 실제 구간(어디서→어디)", "▶ 실제 좌석", "▶ 실제 횟수(편도/왕복n)", "▶ 인원", "▶ 산정이 맞음(O/X)", "▶ 메모"])
        for n, (i, why, check) in enumerate(picked, 1):
            r, o = rows[i], base[i]
            w.writerow([n, why, check, r["date"], r["dept"], r["pos"], r["origin"], r["via"], r["dest"], r["visit"],
                        int(r["fare"]), r["days"], r["purpose"], r["att"],
                        o["g"], o["label"], o["basis"], o["legs"], o["km"], o["kg"], "", "", "", "", "", ""])
    print(f"\nA {len(A):,}행에서 {len(picked)}행 뽑음 → {a.out}  (원본 장소명·첨부 ID 포함 · 커밋하지 말 것)")
    for why, n in Counter(w for _, w, _ in picked).items():
        print(f"  {n:>2}행  {why}")
    if a.distinct:
        print("\n케이스마다 한 행씩 뽑았으므로 '케이스 몇 가지가 맞았나' 는 셀 수 있지만 **행 기준 오류율은 아니다**.")
        print("케이스는 대부분 건수가 적어(440가지 중 상위 몇 개에 행이 몰려 있다) 뽑힌 케이스가 덮는 행이 작다.")
        print("행 기준 비율이 필요하면 --random 을 쓴다 — 30행에서 0건 틀리면 오류율 9.5% 이하(95% 신뢰).")
    elif not a.random:
        print("\n층을 일부러 치우치게 뽑았으므로 오류율 계산에 쓰면 안 된다(오류 '유형'을 찾는 표본이다).")
        print("비율이 필요하면 --random 으로 무작위 표본을 따로 뽑는다 — 30행에서 0건 틀리면 오류율 9.5% 이하(95% 신뢰).")


# ───────────────────────── 실행 ─────────────────────────
def main():
    ap = argparse.ArgumentParser(description="출장(철도) Scope 3 분석 — eval · verify · sample")
    ap.add_argument("--discounts", help="고정 할인 명단 JSON {가명: 50} (비공개, 없으면 적용 안 함)")
    ap.add_argument("--places", help="장소 사전 JSON {장소: {points, confidence}} (비공개, 없으면 규칙만)")
    sub = ap.add_subparsers(dest="cmd", required=True)

    e = sub.add_parser("eval", help="재산정 · 등급 분포 · 라벨 우선순위")
    e.add_argument("xls")
    e.add_argument("--top", type=int, default=25, help="라벨 우선순위로 보여 줄 조합 수")
    e.add_argument("--dump", help="행별 결과 CSV (원본 장소명 포함 — 커밋 금지)")
    e.add_argument("--grade", help="--dump 을 이 등급만 (예: A)")

    v = sub.add_parser("verify", help="A 등급 검증 3종")
    v.add_argument("xls")
    v.add_argument("--seed", type=int, default=7, help="장소 셔플 씨앗 (바꿔 돌려 안정성을 본다)")

    s = sub.add_parser("sample", help="승차권 대조용 층화 표본")
    s.add_argument("xls")
    s.add_argument("--out", required=True, help="표본 CSV 경로 (원본 장소명·첨부 ID 포함 — 커밋 금지)")
    s.add_argument("--n", type=int, default=30)
    s.add_argument("--seed", type=int, default=1)
    s.add_argument("--random", action="store_true", help="층화 대신 무작위로 뽑는다 (오류율 측정용)")
    s.add_argument("--distinct", action="store_true",
                   help="서로 다른 '케이스'(판정 근거)끼리 무작위로 뽑는다 — 같은 금액이 여러 번 나오지 않게")
    s.add_argument("--cases", action="store_true",
                   help="건수 많은 케이스부터 한 행씩 뽑는다 — 적은 수로 많은 행을 덮는다(확정 비율 검증용)")
    s.add_argument("--best", action="store_true",
                   help="가치 높은 것만 추려 뽑는다 — 이미 확인된 케이스를 빼고 '커버리지 큰 케이스'와 '어긋난 장소'를 섞는다")
    s.add_argument("--odd", action="store_true",
                   help="상위 케이스 안에서 장소 원문이 그 구간과 어긋날 수 있는 행 (판교·과천·자택·경산 등) — --cases 의 보완")
    s.add_argument("--cases-top", type=int, default=30, help="--odd 가 들여다볼 상위 케이스 수 (기본 30)")
    s.add_argument("--stations", action="store_true",
                   help="A 가 **아닌** 행 중 역 모호성(수서·광명 vs 서울)이 원인인 금액대를 건수 큰 순으로 한 행씩 — A 비율을 올리는 표본")

    a = ap.parse_args()
    import json
    disc = json.loads(pathlib.Path(a.discounts).read_text(encoding="utf-8")) if a.discounts else {}
    place_map = json.loads(pathlib.Path(a.places).read_text(encoding="utf-8")) if a.places else {}
    rows = load_rail(a.xls)
    for r in rows:
        r["disc"] = disc.get(str(r.get("pid") or "").strip(), 0)
    with sync_playwright() as pw:
        eng = Engine(pw, place_map)
        try:
            {"eval": cmd_eval, "verify": cmd_verify, "sample": cmd_sample}[a.cmd](a, rows, eng)
        finally:
            eng.close()


if __name__ == "__main__":
    sys.exit(main())
