"""
운임·거리 엑셀(NIA_Scope3_KTX_SRT_…xlsx) → js/trip-data.js 안의 출장 산정 기준표

    python tools/scope3-trip/build_trip_ref.py <운임표.xlsx> js/trip-data.js

js/trip-data.js 의 /* @trip-ref-start */ … /* @trip-ref-end */ 사이를 새로 씁니다.
(블록 경계 주석은 이 도구와 tests/test_trip_rail.py 가 찾는 표시입니다)

시트: 출장운임_판정기준 · KTX_주요일반실 · SRT_일반실505 · 공식운행거리1412
같은 역쌍에 거리가 여럿이면 거리표ID가 가장 앞선 표(표1, 고속선 대표 경로)를 쓴다.
"""
import json
import re
import sys

import openpyxl

VERSION = "2026-11-13"

# 판정기준표의 '대표 경로'에 나오는 역·권역 → 도시 (js/trip-engine.js 의 TRIP_STN_CITY 와 같은 기준)
LABEL_CITY = {"동대구": "대구", "서대구": "대구", "대구권": "대구", "서울": "서울", "용산": "서울", "광명": "서울", "수서": "서울", "오송": "세종"}

# 수서(SRT) 역간 영업거리 — (주)에스알 '경부선 영업거리' (공공데이터포털 15040194, 2021년 1분기 기준).
#  js/trip-engine.js 의 TRIP_SUSEO_KM 과 같은 값이어야 한다. 2026-11-30 이 표를 받기 전에는 SRT 행의
#  거리를 출처가 없어 전부 '추정' 으로 적었고, 그 때문에 수서 구간이 A 조건 ④(공식 거리)에서 탈락했다.
SUSEO_KM = {32.4, 53.4, 78.5, 107.2, 142.3, 216.1, 269.2, 318.2, 348.2, 399.9}


def label_cities(label):
    """'동대구→오송→서울' → ['대구', '서울'] (처음과 끝)"""
    stops = [LABEL_CITY[t] for t in re.split(r"[↔→/]", label) if t in LABEL_CITY]
    assert len(stops) >= 2 and stops[0] != stops[-1], f"판정기준 경로를 읽지 못했습니다: {label}"
    return [stops[0], stops[-1]]


def main(src, out):
    wb = openpyxl.load_workbook(src, data_only=True)
    rows = lambda name: list(wb[name].iter_rows(min_row=2, values_only=True))

    judgment = []
    for label, train, fare, count, km, *_ in rows("출장운임_판정기준"):
        km_q = "공식"
        if km is None:
            km, km_q = 269.2, "공식"   # 수서–동대구 (SR 공식 영업거리)
        if train == "SRT" and km not in SUSEO_KM:
            km_q = "추정"              # SR 공식표에 없는 거리만 추정 (2026-11-30 이전에는 SRT 전부 추정이었다)
        judgment.append(dict(fare=fare, train=train, legs=1 if "편도 1회" in count else 2,
                             km=km, kmQ=km_q, label=label, cities=label_cities(label)))

    fares, seen = [], set()
    for train, sheet in (("KTX", "KTX_주요일반실"), ("SRT", "SRT_일반실505")):
        for _, a, b, fare, *_ in rows(sheet):
            key = (frozenset((a, b)), fare)
            if key in seen:
                continue
            seen.add(key)
            fares.append(dict(a=a, b=b, fare=fare, train=train))

    best = {}
    for table_id, _, a, b, km, *_ in rows("공식운행거리1412"):
        key = tuple(sorted((a, b)))
        if key not in best or table_id < best[key][0]:
            best[key] = (table_id, km)
    dist = [[a, b, km] for (a, b), (_, km) in sorted(best.items())]

    ref = dict(
        version=VERSION,
        source="한국철도공사 철도운행거리 2024-09-01 · KTX 주요 일반실 운임 · SR 운임현황 2026.8 · NIA 출장운임 판정기준",
        factors=dict(rail=0.0219, gangneung=0.0716),
        judgment=judgment, fares=fares, dist=dist,
    )
    block = ("/* @trip-ref-start */\n"
             "/* 출장(철도) 산정 기준표 — tools/scope3-trip/build_trip_ref.py 가 만든 블록 (직접 고치지 마세요) */\n"
             "window.TRIP_REF = " + json.dumps(ref, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/") + ";\n"
             "/* @trip-ref-end */")
    html = open(out, encoding="utf-8").read()
    start, end = html.find("/* @trip-ref-start */"), html.find("/* @trip-ref-end */")
    assert start >= 0 and end > start, f"{out} 에서 @trip-ref-start … @trip-ref-end 를 찾지 못했습니다"
    html = html[:start] + block + html[end + len("/* @trip-ref-end */"):]
    with open(out, "w", encoding="utf-8") as fh:
        fh.write(html)
    print(f"판정 {len(judgment)}행 · 운임 {len(fares)}개 · 거리 역쌍 {len(dist)}개 → {out}")


if __name__ == "__main__":
    main(*sys.argv[1:3])
