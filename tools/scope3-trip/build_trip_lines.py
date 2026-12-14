"""
철도운행거리 엑셀 → js/trip-data.js 안의 '일반선'(KTX 가 아닌 노선) 역 거리표

    python3 tools/scope3-trip/build_trip_lines.py <철도운행거리.xlsx> js/trip-data.js

js/trip-data.js 의 /* @trip-lines-start */ … /* @trip-lines-end */ 사이를 새로 씁니다.
(블록 경계 주석은 이 도구와 tests/test_trip_rail.py 가 찾는 표시입니다)

왜 이 도구가 따로 있나
----------------------
기준표(@trip-ref)의 거리표는 KTX·SRT 가 다니는 역 88개뿐이다. 춘천(경춘선)·홍성(장항선)처럼
KTX 가 안 가는 곳은 거리가 없어서, 엔진이 그 행의 교통비를 **엉뚱한 KTX 구간**으로 설명했다.
(예: '춘천→서울 19,200원' → 'KTX 용산→천안아산 편도 특실'. 2026-12-11 확인, 99행)

읽는 방법 — 삼각 행렬
---------------------
철도운행거리 엑셀의 노선 시트는 대각선에 역 이름이 있고 그 오른쪽에 다음 역들까지의 거리가 있다.
한 시트에 표가 둘 이상 겹쳐 있어(6번 시트: 경원선 + 경춘선) 자동 탐지가 섞인다.
그래서 표마다 **대각선의 자리를 명시**한다 — 행 = OFF + 열. 사람이 눈으로 확인할 수 있고,
엑셀이 바뀌면 assert 가 멈춘다.

방향도 표마다 다르다. 용산선은 이름이 왼쪽이고 거리가 **오른쪽**(위삼각)인데,
경춘선·중앙선·장항선은 이름이 오른쪽 끝이고 거리가 **왼쪽**(아래삼각)이다.
처음에 전부 위삼각으로 읽어 경춘선이 4쌍·중앙선이 0쌍만 나왔다.
"""
import json
import pathlib
import re
import sys

import openpyxl

VERSION = "2026-12-11"
SOURCE = "한국철도공사 철도운행거리 2024-09-01 (6-경원,경춘 · 8-장항,경인 · 14-중앙 시트)"

#  (표 이름, 시트, 행=OFF+열, 첫 열, 삼각 방향, 역 이름들) — 역 이름은 대각선에서 읽은 값과 맞는지 검사한다
TABLES = [
    ("경춘선", "6-경원, 경춘", 19, 1, "아래",
     ["망우", "신내", "갈매", "별내", "퇴계원", "사릉", "금곡", "평내호평", "천마산", "마석",
      "대성리", "청평", "상천", "가평", "굴봉산", "백양리", "강촌", "김유정", "남춘천", "춘천"]),
    ("용산선", "6-경원, 경춘", 2, 1, "위",
     ["용산", "이촌", "서빙고", "한남", "옥수", "응봉", "왕십리", "청량리"]),
    ("중앙선", "14-중앙", 16, 1, "아래", ["청량리", "회기", "중랑", "상봉", "망우"]),
    ("장항선", "8-장항, 경인", 6, 1, "아래",
     ["천안", "봉명", "쌍용", "아산", "탕정", "배방", "온양온천", "신창", "도고온천", "신례원",
      "예산", "삽교", "화양", "홍성", "신성", "광천", "원죽", "청소", "주포", "대천",
      "남포", "웅천", "판교", "서천", "장항", "군산"]),
]


def read_table(sh, off, col0, side, names):
    """삼각 행렬 한 장 → {(역a, 역b): km}. 대각선 이름이 어긋나면 멈춘다.

       side '위'  — 이름 칸의 오른쪽이 뒤 역들까지의 거리
       side '아래' — 이름 칸의 왼쪽이 앞 역들까지의 거리
    """
    grid = [list(r) for r in sh.iter_rows(values_only=True)]
    cell = lambda r, c: grid[r - 1][c - 1] if 0 < r <= len(grid) and 0 < c <= len(grid[r - 1]) else None
    for i, nm in enumerate(names):
        c = col0 + i
        got = cell(off + c, c)
        got = str(got).strip() if got is not None else ""
        assert got == nm, f"대각선이 어긋났습니다: r{off + c}c{c} 에 '{nm}' 을 기대했는데 '{got}'"
    out = {}
    for i, a in enumerate(names):
        r = off + col0 + i
        rng = range(i + 1, len(names)) if side == "위" else range(0, i)
        for j in rng:
            v = cell(r, col0 + j)
            if isinstance(v, (int, float)):
                out[(a, names[j])] = round(float(v), 1)
    n = len(names)
    assert len(out) == n * (n - 1) // 2, f"{a} 표의 쌍이 {len(out)}개 — {n * (n - 1) // 2}개여야 합니다"
    return out


def main(src, out):
    wb = openpyxl.load_workbook(src, data_only=True)
    tab, stn = {}, {}
    for name, sheet, off, col0, side, names in TABLES:
        tab[name] = read_table(wb[sheet], off, col0, side, names)
        stn[name] = names
        print(f"  {name:6s} 역 {len(names):2d}개 · 쌍 {len(tab[name]):3d}개")

    #  아래삼각으로 읽은 표는 (뒤 역, 앞 역) 로 담기므로 방향을 가리지 않고 찾는다
    km = lambda t, a, b: 0.0 if a == b else (tab[t].get((a, b)) or tab[t][(b, a)])

    #  ITX-청춘은 용산–청량리(용산선) → 청량리–망우(중앙선) → 망우–○○(경춘선) 으로 간다.
    #  세 노선을 이어야 용산 기점 거리가 나온다 — 한 시트에 없는 이유.
    base = round(km("용산선", "용산", "청량리") + km("중앙선", "청량리", "망우"), 1)
    gc = {t: round(base + km("경춘선", "망우", t), 1) for t in stn["경춘선"]}
    print(f"  경춘선: 용산-청량리 {km('용산선', '용산', '청량리')} + 청량리-망우 {km('중앙선', '청량리', '망우')}"
          f" = 기점 {base} km → 남춘천 {gc['남춘천']} · 춘천 {gc['춘천']}")

    #  장항선은 아산역 기점. 아산역은 천안아산역(KTX)과 붙어 있어 KTX 로 온 뒤 갈아탄다.
    jh = {t: km("장항선", "아산", t) for t in stn["장항선"]}
    print(f"  장항선: 아산 기점 → 홍성 {jh['홍성']} · 대천 {jh['대천']} · 예산 {jh['예산']}")

    data = {
        "version": VERSION, "source": SOURCE,
        "lines": [
            {"id": "경춘선", "city": "춘천권", "hub": "용산", "train": "ITX-청춘",
             "note": f"용산 기점 — 용산선 용산-청량리 {km('용산선', '용산', '청량리')}km"
                     f" + 중앙선 청량리-망우 {km('중앙선', '청량리', '망우')}km + 경춘선",
             "km": dict(sorted(gc.items(), key=lambda kv: kv[1]))},
            {"id": "장항선", "city": "홍성권", "hub": "천안아산", "train": "새마을",
             "note": "아산 기점 — 아산역은 천안아산역(KTX)과 붙어 있어 KTX 로 온 뒤 갈아탄다",
             "km": dict(sorted(jh.items(), key=lambda kv: kv[1]))},
        ],
    }
    body = ("/* 출장(철도) 일반선 역 거리 — tools/scope3-trip/build_trip_lines.py 가 만든 블록 (직접 고치지 마세요) */\n"
            "window.TRIP_LINES = " + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";")
    p = pathlib.Path(out)
    s = p.read_text(encoding="utf-8")
    pat = re.compile(r"(/\* @trip-lines-start \*/\n).*?(\n/\* @trip-lines-end \*/)", re.S)
    if pat.search(s):
        s = pat.sub(lambda m: m.group(1) + body + m.group(2), s)
    else:   # 블록이 없으면 @trip-labels 블록 앞에 새로 만든다
        anchor = "/* @trip-labels-start */"
        assert anchor in s, "@trip-labels 블록을 찾지 못했습니다"
        s = s.replace(anchor, "/* @trip-lines-start */\n" + body + "\n/* @trip-lines-end */\n" + anchor)
    p.write_text(s, encoding="utf-8")
    print(f"→ {out} 의 @trip-lines 블록을 새로 썼습니다 ({len(body):,} 바이트)")


if __name__ == "__main__":
    assert len(sys.argv) == 3, __doc__
    main(sys.argv[1], sys.argv[2])
