"""경로표(@trip-routes) 생성 — 사용자가 승차권으로 확인해 준 '그 금액의 실제 이동경로'.

라벨(@trip-labels)과 무엇이 다른가:
  라벨   [도시 모음 | 금액] 이 똑같아야 걸린다. 사용자가 확인한 그 자리에만 쓴다
  경로표 **금액으로 찾고 도시로 거른다** — 경로가 지나는 도시가 그 행의 출발·경유·목적을
         모두 품으면 쓴다. 같은 금액의 다른 도시 조합에도 퍼진다

왜 필요한가 (2026-12-13 사용자 설계):
  운임이 안 맞는데 '동대구-서울' 이라고 적는 것은 추정이 아니라 틀린 것이다.
  운임표 조합만으로는 못 가린다 — D 1,881행이 경로 여러 개로 갈렸다.
  사용자가 금액별 실제 경로를 넣어 주면 그것을 쌓아 쓴다.

입력은 CSV (금액 · 기간 · 경로 · 구간별운임). 역 이름은 공식 거리표에 있는 것만 쓴다.
  61800,전,오송-서울-오송-동대구,18500+18500+24800

**적힌 운임의 합이 금액과 맞는지 반드시 확인한다** — 2026-12-11 에 합이 안 맞는 승차권을
라벨로 박았다가 빼낸 일이 있다(36,700 에 411.4km). 사람이 옮겨 적는 칸이라 짝이 틀린다.

  python3 tools/scope3-trip/build_trip_routes.py <경로.csv> js/trip-data.js
"""
import csv, io, json, re, sys

CITY = {"서울": "서울", "용산": "서울", "광명": "서울", "수서": "서울", "영등포": "서울", "행신": "서울",
        "동대구": "대구", "서대구": "대구", "대구": "대구", "오송": "세종", "대전": "대전", "서대전": "대전",
        "천안아산": "천안", "김천구미": "김천", "부산": "부산", "울산": "울산", "포항": "포항",
        "광주송정": "광주", "목포": "목포", "전주": "전주", "여수엑스포": "여수", "창원": "창원",
        "강릉": "강릉", "동탄": "화성", "청량리": "서울", "안동": "안동", "수원": "수원", "평택지제": "평택"}

BLOCK = "@trip-routes"


def legs_of(path):
    """'오송-서울/수서-오송-동대구' → [['오송','서울'], ['수서','오송','동대구']]

    `/` 는 구간이 아니라 **여정이 끊기는 표시**다 — 서울에서 내려 수서에서 다시 탄 것이지
    서울–수서를 열차로 간 것이 아니다. 끊긴 사이는 거리에 넣지 않는다.
    (처음에 `/` 를 구간으로 세어 세 건을 '합이 안 맞는다' 고 잘못 걸렀다)
    """
    trips = []
    for part in path.split("/"):
        st = [x.strip() for x in re.split(r"[-→]", part) if x.strip()]
        assert len(st) >= 2, f"경로를 읽지 못했습니다: {path}"
        for x in st:
            assert x in CITY, f"도시를 모르는 역입니다: {x} ({path}) — CITY 에 넣어 주세요"
        trips.append(st)
    return trips


def main(src, out):
    items, bad = [], []
    for i, r in enumerate(csv.DictReader(io.open(src, encoding="utf-8-sig")), 1):
        fare = int(str(r["금액"]).replace(",", "").strip())
        fares = [int(x) for x in re.findall(r"\d+", r["구간별운임"])]
        trips = legs_of(r["경로"])
        nlegs = sum(len(t) - 1 for t in trips)
        flat = [x for t in trips for x in t]
        #  구간 수와 운임 개수가 맞아야 하고, 합이 금액과 같아야 한다
        if len(fares) != nlegs or sum(fares) != fare:
            bad.append((i, fare, sum(fares), nlegs, len(fares), r["경로"], r["구간별운임"]))
            continue
        items.append(dict(id=f"R{i}", fare=fare, period=(r.get("기간") or "전").strip(),
                          path=["/".join("-".join(t) for t in trips)], trips=trips,
                          cities=sorted({CITY[x] for x in flat}),
                          legs=nlegs, km=None, fares=fares,
                          basis=(r.get("근거") or "승차권 확인").strip(),
                          confirmed=(r.get("확인일") or "").strip()))
    if bad:
        print("합이 맞지 않아 뺀 행 %d개 — 사용자에게 다시 물어야 합니다:" % len(bad))
        for i, fare, got, nl, nf, path, txt in bad:
            why = "합 %+d" % (got - fare) if got != fare else "구간 %d개인데 운임 %d개" % (nl, nf)
            print("   %3d행  금액 %7d · 적힌 합 %7d (%s)  %s  [%s]" % (i, fare, got, why, path, txt))
    #  거리는 **공식 거리표에서만** 가져온다 — 엔진을 브라우저에 넣고 물어본다(tools/scope3-trip/trip.py 와 같은 방식).
    #   한 구간이라도 공식 거리가 없으면 그 경로는 넣지 않는다. 추정 거리를 섞으면 A 조건 ④ 가 무너진다
    km_of, drop = station_km(), []
    for t in items:
        try:
            t["km"] = round(sum(km_of(a, b) for tr in t["trips"] for a, b in zip(tr, tr[1:])), 1)
        except KeyError as e:
            drop.append((t, e.args[0]))
    items = [t for t in items if t["km"] is not None]
    for t, miss in drop:
        print("   거리표에 없어 뺌: %s (%s)" % (t["path"][0], miss))
    for t in items:
        t.pop("trips"); t.pop("fares")
        t["path"] = t["path"][0]   # 원문 그대로: '-' 이어 탄 구간 · '/' 내렸다 다시 탄 자리
    print("경로 %d개" % len(items))
    write(out, items)
    return items, bad


def station_km():
    """공식 역간 거리 — js/trip-engine.js 의 tripBuildRef 가 쓰는 표 그대로."""
    src = io.open("js/trip-data.js", encoding="utf-8").read()
    ref = json.loads(re.search(r"window\.TRIP_REF = (\{.*?\});\n", src, re.S).group(1))
    eng = io.open("js/trip-engine.js", encoding="utf-8").read()
    extra = [[a, b, float(k)] for a, b, k in
             re.findall(r"\['([가-힣]+)', '([가-힣]+)', ([\d.]+)\]", eng.split("TRIP_EXTRA_KM = [")[1].split("];")[0])]
    suseo = dict((m[0], float(m[1])) for m in
                 re.findall(r"([가-힣]+): ([\d.]+)", eng.split("TRIP_SUSEO_KM = {")[1].split("};")[0]))
    DT = {}
    for a, b, k in list(ref["dist"]) + extra:
        DT[(a, b)] = DT[(b, a)] = k
    for st, k in suseo.items():
        DT.setdefault(("수서", st), k); DT.setdefault((st, "수서"), k)

    def km(a, b):
        if a == b:
            return 0.0
        if (a, b) not in DT:
            raise KeyError(f"{a}-{b}")
        return DT[(a, b)]
    return km


def write(out, items):
    """js/trip-data.js 의 @trip-routes 블록을 통째로 바꿔 쓴다."""
    body = ("window.TRIP_ROUTES = {\"version\":\"2026-12-13\",\"items\":[\n"
            + ",\n".join("  " + json.dumps(t, ensure_ascii=False) for t in items) + "\n]};")
    src = io.open(out, encoding="utf-8").read()
    head = f"//  {BLOCK} — 사용자가 승차권으로 확인해 준 '그 금액의 실제 이동경로'. tools/scope3-trip/build_trip_routes.py 가 만든다.\n"
    mark = f"//  {BLOCK}"
    if mark in src:
        i = src.index(mark); j = src.index("};", src.index("window.TRIP_ROUTES", i)) + 3
        src = src[:i] + head + body + src[j:]
    else:
        src = src.rstrip() + "\n\n" + head + body + "\n"
    io.open(out, "w", encoding="utf-8").write(src)
    print("%s 에 썼습니다" % out)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else "js/trip-data.js")
