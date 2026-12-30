"""경로 이력(@trip-paths) 생성 — 승차권에서 실제로 나온 적 있는 경로와 구간별 운임.

왜 필요한가 (2026-12-30 사용자 설계 · docs/decisions/099):
  교통비가 적힌 구간의 운임표로 설명되지 않는 행(D)은 거리를 자리값으로 두었다. 사용자가 순서를 정했다 —
  ① 출발지·목적지로 구간을 정하고 ② 교통비에 맞는 경로를 찾고 ③ 승차권에서 그렇게 간 적이 있는지 본다.

입력은 @trip-labels 하나다. 라벨의 근거 문구에서 구간과 운임을 읽되, 운임 합이 교통비와 같고
구간 거리 합이 라벨 거리와 같은 것만 쓴다(잘못 읽은 경로가 섞이지 않게). 라벨을 고치면 다시 돌린다.

  python3 tools/scope3-trip/build_trip_paths.py            # js/trip-data.js 를 고쳐 쓴다
"""
import collections, io, json, pathlib, re, sys

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tests"))
import test_trip_rail as T  # noqa: E402  — 엔진을 브라우저에 넣는 부분을 같이 쓴다

DATA = ROOT / "js" / "trip-data.js"
#  운임표에 없는 구간의 거리 — 승차권 라벨에 쓴 값과 같다
EXTRA = {"동대구|동탄": 236.8, "동대구|수원": 251.7, "수서|오송": 107.2, "대전|수서": 142.3, "동대구|창원중앙": 94.4, "동대구|행신": 301.6, "오송|행신": 139.6, "동탄|오송": 74.8}
LEG = re.compile(r"(?:([가-힣]+)[→↔]([가-힣]+)[^0-9+→↔.=]{0,12})?(\d{1,2},\d{3})(?:×(\d))?")
JS = """() => { const o = {}; for (const [f, l] of __ref.one) for (const s of l) {
  if (/특실/.test(s.cls) || s.dk) continue; const k = [s.a, s.b].sort().join('|'); (o[k] ||= { km: s.km, f: [] }).f.push(f); } return o; }"""


def legs_of(label, km):
    """근거 문구 → [(구간, 운임), …]. 합이 맞지 않으면 None"""
    legs, pair = [], None
    for m in LEG.finditer(label["basis"].split("=")[0]):
        if m[1]:
            k = "|".join(sorted((m[1], m[2])))
            pair = k if k in km else None
        if pair:
            legs += [(pair, int(m[3].replace(",", "")))] * int(m[4] or 1)
    fare = int(label["key"].split("|")[-1])
    for n in range(len(legs), 0, -1):
        if sum(f for _, f in legs[:n]) == fare and abs(sum(km[k] for k, _ in legs[:n]) - label["km"]) < 0.15:
            return legs[:n]
    return None


def main():
    src = DATA.read_text(encoding="utf-8")
    block = src[src.index("/* @trip-labels-start */"):src.index("/* @trip-labels-end */")]
    labels = [json.loads(m[1]) for m in re.finditer(r'^\s*(\{"id":.*\}),?\s*$', block, re.M)]
    with sync_playwright() as pw:
        br, page = T.open_engine(pw)
        table = page.evaluate(JS)
        br.close()
    km = {**{k: v["km"] for k, v in table.items()}, **EXTRA}
    fares = {k: set(v["f"]) for k, v in table.items()}
    seen, used = collections.Counter(), 0
    for l in labels:
        if l.get("period") == "후" or l.get("near") or l.get("noticket") or l.get("nopath"):   # noticket = 승차권을 보지 않고 확정한 것 · nopath = 네 구간이라 할인 운임까지 풀면 아무 금액이나 맞는다(엔진 tripTwoCity 가 따로 본다)
            continue
        if "특실" in l["basis"]:   # 특실 운임이 일반 운임 목록에 섞이면 83,500 을 '특실 53,100 + P22 할인 30,400' 으로 푼다
            continue
        legs = legs_of(l, km)
        if not legs:
            continue
        used += 1
        seen[("|".join(sorted(set(l["key"].split("|")[:-1]))), tuple(sorted(k for k, _ in legs)))] += 1
        for k, f in legs:
            fares.setdefault(k, set()).add(f)
    need = sorted({k for _, t in seen for k in t})
    items = [{"key": c, "legs": list(t), "km": round(sum(km[k] for k in t), 1), "n": n} for (c, t), n in sorted(seen.items())]
    body = ("/* @trip-paths-start */\n//  승차권에서 나온 적 있는 경로 — tools/scope3-trip/build_trip_paths.py 가 @trip-labels 에서 만든다. 손으로 고치지 않는다\n"
            "window.TRIP_PATHS = {\"period\":\"전\",\"fares\":" + json.dumps({k: sorted(fares[k]) for k in need}, ensure_ascii=False, separators=(",", ":"))
            + ",\"items\":[\n" + ",\n".join("  " + json.dumps(i, ensure_ascii=False, separators=(",", ":")) for i in items) + "\n]};\n/* @trip-paths-end */")
    if "/* @trip-paths-start */" in src:
        src = src[:src.index("/* @trip-paths-start */")] + body + src[src.index("/* @trip-paths-end */") + len("/* @trip-paths-end */"):]
    else:
        src = src.replace("/* @trip-stations-start */", body + "\n/* @trip-stations-start */", 1)
    DATA.write_text(src, encoding="utf-8")
    print(f"라벨 {len(labels)}개 중 경로를 읽은 것 {used}개 · 경로 {len(items)}가지 · 구간 {len(need)}개")


if __name__ == "__main__":
    main()
