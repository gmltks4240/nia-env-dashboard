#!/usr/bin/env python3
"""전국 철도역 사전을 만든다 — `js/trip-data.js` 의 `@trip-stations` 블록.

왜 만드나
---------
장소를 읽는 규칙(`TRIP_PAT`)이 NIA 가 가는 곳만 담은 키워드 목록이어서,
새 장소가 생길 때마다 손으로 늘려야 했다. 전국 역 이름을 **출처 있는 자료**로
한 번 넣어 두면 그 일이 줄어든다(2026-12-13 사용자 요청 — "범용으로 쓰게").

출처
----
공공데이터포털 「국가철도공단_철도역 정보」 — 역이름 · 주소 · 관련노선 · 열차정차횟수.
내려받기가 로그인을 요구해 사용자가 자료를 직접 건네주었다.
**이 목록은 여객 일반·고속철도 역만 담는다** — 전철 전용역(수인·경인 등)은 들어 있지 않다.
사람이 손으로 고치지 않는다. 자료가 갱신되면 이 도구를 다시 돌린다.

쓰는 법
-------
    python3 tools/scope3-trip/build_trip_stations.py <역정보.tsv|csv> [대상파일]

입력은 머리글 없이 탭(또는 쉼표)으로 나눈 네 칸:
    역이름 <TAB> 주소 <TAB> 관련노선 <TAB> 열차정차횟수

무엇을 넣고 무엇을 빼나
----------------------
- **정차횟수 0** 인 역은 뺀다(상봉·오송·만종·동백산 — 전동열차만 서거나 운전취급만 한다).
  단 오송은 이미 `TRIP_PAT` 가 세종으로 읽으므로 손실이 없다.
- **평범한 낱말과 같은 역 이름**은 뺀다(`BAN`). '예산 심의' 가 장항선 예산역이 되면
  지금 맞는 행이 망가진다. 실제로 느슨하게 맞췄을 때
  '중앙교육연수원'→수원역 · '양산부산대병원'→부산역 · '지평 그랜드센트럴'→지평역 이 나왔다.
- 권역(`TRIP_POINTS`)은 **주소의 시·군·구**로만 잇는다. 기억으로 채우지 않는다.
  이어지지 않는 역은 권역 없이 사전에만 남긴다 — 이름·주소·노선·정차횟수는 그대로 쓸모가 있다.
"""
import csv
import io
import os
import re
import sys

MARK = "trip-stations"
A = "/* @%s-start */\n" % MARK
B = "/* @%s-end */\n" % MARK

#  평범한 낱말과 겹쳐 오탐을 내는 역 이름 — 사전에 넣지 않는다.
#  '예산'(돈) · '청소'(치우기) 는 docs/decisions/070 에서 이미 일부러 뺀 이름이다.
BAN = {
    "예산", "청소", "신성", "중앙", "동해", "신창", "온양온천", "상동", "신동", "일신",
    "대야", "화본", "상봉", "건천", "현동", "득량", "예당", "조성", "판교", "지평",
    "분천", "승부", "석포", "삼례", "함열", "다시", "연산", "반성", "개포", "옥산",
    "청리", "주덕", "삼탄", "약목", "부강", "전의", "덕하", "임기", "하양", "극락강",
}

#  주소의 시·군·구 → 우리 권역. **자료의 주소로만 잇는다.**
#  권역 이름은 js/trip-engine.js 의 TRIP_POINTS 와 같아야 한다.
AREA = [
    # (권역, 주소에서 찾을 글자)
    #  수도권이라도 **운임표가 받쳐 주는 역만** 서울권으로 본다.
    #   수원·안양·오산·평택·양평은 KTX 서울역이 아니라 경부선·중앙선 전철역이다.
    #   서울권으로 읽어 두면 교통비가 우연히 동대구-서울 운임과 맞을 때 거리가
    #   286.7km 로 잘못 확정(A)된다. 못 읽은 채로 두는 쪽이 안전하다.
    ("서울", r"서울(특별)?시|^경기도 (광명|고양)"),
    ("대구", r"대구광역시|^경상북도 (경산|칠곡)"),
    ("세종", r"세종특별자치시|^충청북도 청주시"),
    ("대전", r"대전광역시"),
    ("부산", r"부산광역시 (동구|부산진구)"),
    ("천안아산", r"^충청남도 (천안|아산)"),
    ("김천구미", r"^경상북도 (김천|구미)"),
    ("경주", r"^경상북도 경주시"),
    ("울산", r"울산광역시"),
    ("포항", r"^경상북도 포항시"),
    ("광주송정", r"광주광역시"),
    ("나주", r"^전라남도 나주시"),
    ("익산", r"^전라(북도|북) 익산시"),
    ("전주", r"^전라(북도|북) (전주|완주)"),
    ("목포", r"^전(라남도|남) (목포|무안)"),
    ("여수EXPO", r"^전라남도 여수시"),
    ("순천", r"^전라남도 순천시"),
    ("진주", r"^경상남도 진주시"),
    ("창원", r"^경(상남도|남) 창원시"),
    ("밀양", r"^경상남도 밀양시"),
    ("정읍", r"^전라(북도|북) 정읍시"),
    ("강릉선", r"^강원(도|특별자치도) (강릉|평창|횡성)"),
    ("춘천권", r"^강원(도|특별자치도) 춘천시"),
    ("홍성권", r"^충청남도 (홍성|보령|예산|서천)"),
    #  운임표에 운임·거리가 있어 확정(A)까지 갈 수 있는 역 — 2026-12-13 추가.
    #   계룡·논산·김제는 호남선 쪽끼리만 운임이 있어 대구 출발은 못 풀지만, 글자는 읽힌다.
    ("동탄", r"^경기도 화성시"),
    ("계룡", r"^충청남도 계룡시"),
    ("논산", r"^충청남도 논산시"),
    ("김제", r"^전라(북도|북) 김제시"),
]


def area_of(addr):
    for name, pat in AREA:
        if re.search(pat, addr):
            return name
    return ""


def stops(text):
    """'여객열차 257회' · '전동열차 정차' · '-' · '없음' → 정수(여객열차 횟수)."""
    m = re.search(r"여객열차\s*([0-9,]+)\s*회", text or "")
    if m:
        return int(m.group(1).replace(",", ""))
    m = re.search(r"([0-9,]+)\s*회", text or "")
    if m:
        return int(m.group(1).replace(",", ""))
    #  이미 숫자만 추려 둔 입력(미리 정리한 TSV)도 받는다
    if re.fullmatch(r"[0-9,]+", (text or "").strip()):
        return int(text.strip().replace(",", ""))
    return 0


def read(path):
    raw = io.open(path, encoding="utf-8-sig").read()
    sep = "\t" if "\t" in raw.split("\n")[0] else ","
    out = []
    for row in csv.reader(io.StringIO(raw), delimiter=sep):
        if len(row) < 4:
            continue
        name, addr, lines, cnt = (c.strip() for c in row[:4])
        if not name.endswith("역") or not addr:
            continue
        out.append((name, addr, lines, stops(cnt)))
    return out


def build(rows):
    seen, keep, drop_ban, drop_stop = set(), [], [], []
    for name, addr, lines, cnt in sorted(rows, key=lambda r: r[0]):
        bare = name[:-1]
        if bare in seen:
            continue
        seen.add(bare)
        if bare in BAN:
            drop_ban.append(bare)
            continue
        if cnt <= 0:
            drop_stop.append(bare)
            continue
        #  주소는 시·도 + 시·군·구 까지만 남긴다 — 번지는 쓸 데가 없다
        short = " ".join(addr.split()[:2])
        keep.append((bare, short, area_of(addr), lines.split(",")[0], cnt))
    return keep, drop_ban, drop_stop


def render(keep):
    body = ",\n".join(
        "  ['%s', '%s', '%s', '%s', %d]" % (b, s, a, ln, c) for b, s, a, ln, c in keep
    )
    withc = sum(1 for r in keep if r[2])
    return (
        "//  **전국 철도역 사전** — tools/scope3-trip/build_trip_stations.py 가 만든다. 손으로 고치지 않는다.\n"
        "//   출처: 공공데이터포털 「국가철도공단_철도역 정보」(역이름·주소·관련노선·열차정차횟수).\n"
        "//   한 줄 = [역이름('역' 빼고), 주소(시·도 시·군·구), 권역, 대표노선, 여객열차 정차횟수].\n"
        "//   권역은 **주소로만** 이었다 — 기억으로 채우지 않는다. 빈 칸은 우리 권역 목록에\n"
        "//   해당하는 곳이 없다는 뜻이고, 그 역은 거리·노선 참고용으로만 남는다.\n"
        "//   평범한 낱말과 겹치는 이름(예산·청소·신성 등)과 여객 정차가 없는 역은 도구가 뺀다.\n"
        "//   역 %d개 · 권역이 이어진 것 %d개\n"
        "window.TRIP_STATIONS = [\n%s\n];\n" % (len(keep), withc, body)
    )


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    src = sys.argv[1]
    dst = sys.argv[2] if len(sys.argv) > 2 else os.path.join(
        os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "js", "trip-data.js")
    rows = read(src)
    keep, ban, nostop = build(rows)
    block = render(keep)

    text = io.open(dst, encoding="utf-8").read()
    a, b = A, B
    if a in text and b in text:
        head, rest = text.split(a, 1)
        _, tail = rest.split(b, 1)
        text = head + a + block + b + tail
    else:
        text = text.rstrip("\n") + "\n" + a + block + b
    io.open(dst, "w", encoding="utf-8").write(text)

    print("읽은 역 %d개 → 넣은 역 %d개" % (len(rows), len(keep)))
    print("  권역이 이어진 역 %d개" % sum(1 for r in keep if r[2]))
    print("  평범한 낱말이라 뺀 역 %d개: %s" % (len(ban), " ".join(sorted(ban))))
    print("  여객 정차가 없어 뺀 역 %d개: %s" % (len(nostop), " ".join(sorted(nostop))))
    print("  대상 파일: %s" % dst)


if __name__ == "__main__":
    main()
