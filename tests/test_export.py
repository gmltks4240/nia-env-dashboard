"""
CSV 내보내기 검증
─ 로그인 전에는 내려받기가 막히고 로그인 안내가 뜬다
─ 실적 조회 → 제주·재생에너지 월별 CSV 다운로드
─ 데이터 관리 → 제주·재생에너지 CSV 다운로드
─ 폐기물 선택 시 항목 필터 숨김
"""
import sys, pathlib, re, tempfile
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from harness import *
from playwright.sync_api import sync_playwright, TimeoutError as PWTimeout

E = []
i = 0
def _add(d, s, t, a):
    global i; i += 1
    E.append(erow(i, d, s, t, a))

for m in range(1, 13):
    _add(f"2024-{m:02d}", "제주글로벌센터", "재생에너지", 6000 + m * 100)
    _add(f"2024-{m:02d}", "제주글로벌센터", "전력", 90000)
for m in range(1, 7):
    _add(f"2025-{m:02d}", "제주글로벌센터", "재생에너지", 7000 + m * 100)
    _add(f"2025-{m:02d}", "제주글로벌센터", "전력", 88000)
    _add(f"2025-{m:02d}", "대구본원", "재생에너지", 15000)

SETTINGS = [{"key": "closed_years", "value": ["2024"]}]


def _plain_text_only():
    """변경 이력의 '변경 내용' 은 일반 텍스트여야 한다.

    화면은 esc() 로 넣고 CSV 는 그대로 쓴다. 그 자리에 아이콘 마크업을 섞으면
    화면에는 <svg ...> 가 글자로 뜨고 내보낸 CSV 에도 그대로 적힌다.
    같은 실수가 두 번 있었다 — PR #12(팝업 제목), 이슈 #30(변경 이력·CSV).
    """
    test_name("변경 이력은 일반 텍스트")
    src = (pathlib.Path(__file__).resolve().parent.parent / "js" / "manage.js").read_text(encoding="utf-8")
    m = re.search(r"\n  function logDetail\(r\) \{.*?\n  \}\n", src, re.S)
    ok(m is not None, "logDetail 함수를 찾았다")
    if not m:
        return
    body = re.sub(r"//[^\n]*", "", m.group(0))
    for bad in ("icn(", "<svg", "<span", "<b>"):
        ok(bad not in body, f"logDetail 안에 {bad} 없음")


def run():
    print("\n=== test_export ===")
    _plain_text_only()
    mock = MockRouter(energy=E, settings=SETTINGS)
    tmpdir = tempfile.mkdtemp(prefix="nia_test_")

    with sync_playwright() as pw:
        br, ctx, p, errs = open_page(pw, mock, accept_downloads=True)

        # ── ⓪ 로그인 전: 내려받기 대신 로그인 안내 ──
        # (docs/decisions/001-공개-범위.md — 화면 보기는 공개, 원본은 로그인한 사람만)
        test_name("로그인 전 내려받기 차단")
        p.evaluate("()=>document.querySelector('button[data-tab=history]').click()")
        p.wait_for_timeout(300)
        blocked = False
        try:
            with p.expect_download(timeout=1500):
                p.evaluate("()=>document.getElementById('h-mon-export').click()")
        except PWTimeout:
            blocked = True
        ok(blocked, "로그인 전에는 CSV 가 내려가지 않음")
        toast = p.text_content("#toasts") or ""
        ok("로그인한 뒤에" in toast, f"로그인 안내 토스트 — got '{toast.strip()[:50]}'")
        ok("<" not in toast, "토스트에 태그가 그대로 보이지 않음")
        ok(p.eval_on_selector("#app", "e=>!e.hidden"), "보던 화면은 그대로 (로그인 화면으로 튕기지 않음)")

        sign_in(p)

        # ── ① 실적 조회 → 제주·재생에너지 월별 CSV ──
        test_name("월별 CSV")
        p.evaluate("()=>document.querySelector('button[data-tab=history]').click()")
        p.wait_for_timeout(300)
        p.evaluate("()=>document.querySelector('#nav-site .site-seg button[data-site=\"제주글로벌센터\"]').click()")
        p.wait_for_timeout(300)
        p.evaluate("()=>{const s=document.getElementById('h-cmp-etype');s.value='재생에너지';s.dispatchEvent(new Event('change'))}")
        p.wait_for_timeout(400)

        title = p.text_content("#h-ce-title") or ""
        ok("재생에너지" in title or "제주" in title, f"차트 제목 — got '{title[:40]}'")

        with p.expect_download() as dl:
            p.evaluate("()=>document.getElementById('h-mon-export').click()")
        d = dl.value
        path = f"{tmpdir}/monthly.csv"
        d.save_as(path)
        lines = open(path, encoding="utf-8-sig").read().splitlines()
        ok(len(lines) > 1, f"월별 CSV 행 존재 — {len(lines)} lines")
        ok(".csv" in d.suggested_filename, f"파일명 .csv — got '{d.suggested_filename}'")

        # ── ② 데이터 관리 → 제주·재생에너지 CSV ──
        test_name("관리 CSV")
        p.evaluate("""()=>{
            const set=(id,v)=>{const s=document.getElementById(id);s.value=v;s.dispatchEvent(new Event('change'))};
            set('m-site','제주글로벌센터'); set('m-type','energy'); set('m-item','재생에너지');
        }""")
        p.wait_for_timeout(300)

        item_val = p.eval_on_selector("#m-item", "s=>s.value")
        ok(item_val == "재생에너지", f"항목 필터 — got '{item_val}'")

        with p.expect_download() as dl2:
            p.evaluate("()=>document.getElementById('btn-export').click()")
        d2 = dl2.value
        path2 = f"{tmpdir}/manage.csv"
        d2.save_as(path2)
        mlines = open(path2, encoding="utf-8-sig").read().splitlines()
        ok(len(mlines) > 1, f"관리 CSV 행 존재 — {len(mlines)} lines")

        # CSV에 제주 재생에너지만 있는지
        types_in_csv = sorted(set(l.split('","')[3] for l in mlines[1:] if '","' in l))
        ok(types_in_csv == ["재생에너지"], f"재생에너지만 포함 — got {types_in_csv}")

        # ── ③ 폐기물 선택 시 항목 숨김 ──
        test_name("폐기물 항목 숨김")
        p.evaluate("()=>{const s=document.getElementById('m-type');s.value='waste';s.dispatchEvent(new Event('change'))}")
        p.wait_for_timeout(200)
        hidden = p.eval_on_selector("#m-item", "s=>s.hidden")
        ok(hidden is True, f"항목 필터 숨김 — hidden={hidden}")

        test_name("탭 순회")
        ok(len(errs) == 0, f"JS 에러 없음 — errors: {errs[:3]}")

        br.close()

    return summary()


if __name__ == "__main__":
    sys.exit(0 if run() else 1)
