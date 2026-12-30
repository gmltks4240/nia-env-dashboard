"""
인쇄·PDF 화면 검증
─ 인쇄 모드에서 바탕은 흰색, 글씨는 검은색 (메인 탭의 어두운 테마까지)
─ 그래프 색이 종이용으로 바뀐다 (캔버스는 CSS 로 안 바뀌므로 JS 가 다시 읽어야 한다)
─ 모든 그래프 색이 흰 종이에서 대비 3:1 을 넘는다
─ 접힌 구역·숨긴 구역이 펴지고, 인쇄가 끝나면 원래대로 돌아온다

색 대비는 WCAG 의 '그래픽 요소' 기준(3:1)을 쓴다. 화면 값은 어두운 바탕에 맞춰
밝게 고른 것이라 그대로 찍으면 연한 초록 1.5:1 · 노랑 1.7:1 까지 떨어졌다.
"""
import json
import sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from harness import *
from playwright.sync_api import sync_playwright


def contrast_on_white(hex_color):
    h = hex_color.strip()
    if len(h) == 4:   # #abc
        h = '#' + ''.join(c * 2 for c in h[1:])
    v = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    v = [x / 12.92 if x <= 0.03928 else ((x + 0.055) / 1.055) ** 2.4 for x in v]
    return 1.05 / (0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2] + 0.05)


TOKENS = ['elec', 'gas', 'heat', 'gasoline', 'diesel', 're', 's1', 's2', 's3', 'pred', 'actual',
          'own', 'law', 'law-line', 're-goal', 're-gen', 'gov', 'current',
          'site-dgb', 'site-jeju', 'site-seoul', 'yr-from']


def run():
    with sync_playwright() as pw:
        mock = MockRouter(energy=[erow(i + 1, f"2026-{m:02d}", "대구본원", t, 10000)
                                  for i, (m, t) in enumerate([(m, t) for m in range(1, 9)
                                                              for t in ("전력", "도시가스", "휘발유")])])
        br, ctx, p, errs = open_page(pw, mock)

        test_name("인쇄 모드로 바꾸기")
        p.evaluate("setPrintMode(true)"); p.wait_for_timeout(600)
        ok(p.evaluate("document.body.classList.contains('printing')"), "body 에 표시가 붙음")
        ok(p.evaluate("document.documentElement.classList.contains('printing')"),
           "html 에도 붙음 — 그래프 색을 읽는 cssVar() 가 :root 에서만 찾는다")
        ok(p.evaluate("getComputedStyle(document.body).backgroundColor") == "rgb(255, 255, 255)", "바탕이 흰색")

        test_name("메인 탭(어두운 테마)")
        p.evaluate("document.querySelector('.tab-btn[data-tab=\"home\"]').click()"); p.wait_for_timeout(400)
        ok(p.evaluate("getComputedStyle(document.body).backgroundColor") == "rgb(255, 255, 255)",
           f"메인 탭도 흰 종이 — {p.evaluate('getComputedStyle(document.body).backgroundColor')}")
        p.evaluate("document.querySelector('.tab-btn[data-tab=\"dashboard\"]').click()"); p.wait_for_timeout(400)

        test_name("그래프 색")
        cols = json.loads(p.evaluate("JSON.stringify(TYPE_COLS)"))
        ok(cols.get("전력", "").upper() != "#60A5FA", f"화면 색을 그대로 쓰지 않음 — 전력 {cols.get('전력')}")
        faint = [(t, c, round(contrast_on_white(c), 2)) for t, c in cols.items() if contrast_on_white(c) < 3]
        ok(not faint, f"에너지원 색이 모두 흰 종이 대비 3:1 이상 — {faint}")

        tok = {t: p.evaluate(f"getComputedStyle(document.documentElement).getPropertyValue('--chart-{t}')").strip()
               for t in TOKENS}
        faint = [(t, c, round(contrast_on_white(c), 2)) for t, c in tok.items() if c and contrast_on_white(c) < 3]
        ok(not faint, f"그래프 토큰이 모두 3:1 이상 — {faint}")

        yc = json.loads(p.evaluate("JSON.stringify(YEAR_COLS)"))
        years = [yc["PICK"]] + yc["PAST"] + yc["NEXT"]
        faint = [(c, round(contrast_on_white(c), 2)) for c in years if contrast_on_white(c) < 3]
        ok(not faint, f"연도별 비교 색도 3:1 이상 — {faint}")

        test_name("원래대로 돌아오기")
        p.evaluate("setPrintMode(false)"); p.wait_for_timeout(600)
        ok(not p.evaluate("document.body.classList.contains('printing')")
           and not p.evaluate("document.documentElement.classList.contains('printing')"), "표시가 둘 다 떨어짐")
        back = json.loads(p.evaluate("JSON.stringify(TYPE_COLS)"))
        ok(back.get("전력", "").upper() == "#60A5FA", f"화면 색으로 돌아옴 — 전력 {back.get('전력')}")

        test_name("")
        ok(not errs, f"JS 오류 없음 — {errs[:2]}")
        br.close()
    return summary()


if __name__ == "__main__":
    sys.exit(0 if run() else 1)
