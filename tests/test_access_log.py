"""
접속 기록 · 계정 관리 검증
─ 접속 기록 화면: 시각·이름·이메일·한 일·접속 주소 · 사람/한 일로 걸러 보기
─ 표가 아직 없으면(SQL 실행 전) 무엇을 실행해야 하는지 안내
─ 비밀번호 초기화: 확인 → rpc/admin_reset_password → 임시 비밀번호가 '한 번만' 보임
─ 탈퇴 처리: 확인 → rpc/admin_delete_user · 내 계정에는 단추가 없음
─ 로그인·로그아웃이 rpc/log_access 로 남음 (서버가 시각·이메일·주소를 정한다)

DB 함수가 '부르는 사람이 관리자인가' 를 다시 확인하므로, 화면 쪽 단추는 편의일 뿐이다.
여기서는 화면이 올바른 함수를 올바른 값으로 부르는지까지만 본다.
"""
import sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from harness import *
from playwright.sync_api import sync_playwright

USERS = [
    {"user_id": "u-test", "email": "test@example.com", "name": "테스트 관리자", "dept": "", "role": "admin",
     "created_at": "2026-01-02T01:00:00Z", "approved_at": "2026-01-02T01:00:00Z", "approved_by": "첫 관리자 (SQL)"},
    {"user_id": "u-2", "email": "kim@example.com", "name": "김직원", "dept": "환경경영팀", "role": "editor",
     "created_at": "2026-03-02T01:00:00Z", "approved_at": "2026-03-03T01:00:00Z", "approved_by": "test@example.com"},
    {"user_id": "u-3", "email": "new@example.com", "name": "신규", "dept": "", "role": None,
     "created_at": "2026-12-02T01:00:00Z", "approved_at": None, "approved_by": None},
]

LOG = [
    {"id": 5, "user_id": "u-2", "email": "kim@example.com", "event": "login",  "at": "2026-12-29T09:12:00Z", "ip": "203.0.113.9"},
    {"id": 4, "user_id": "u-2", "email": "kim@example.com", "event": "logout", "at": "2026-12-29T10:40:00Z", "ip": "203.0.113.9"},
    {"id": 3, "user_id": "u-3", "email": "new@example.com", "event": "signup", "at": "2026-12-02T01:00:00Z", "ip": None},
    {"id": 2, "user_id": "u-test", "email": "test@example.com", "event": "pw_reset", "at": "2026-12-20T05:00:00Z", "ip": None},
]


def open_manage(pw, mock, sub):
    br, ctx, p, errs = open_page(pw, mock)
    sign_in(p)
    p.evaluate("document.querySelector('.tab-btn[data-tab=\"manage\"]').click()")
    p.evaluate(f"document.querySelector('#tab-manage .subtab-btn[data-sub=\"{sub}\"]').click()")
    p.wait_for_timeout(500)
    return br, p, errs


def run():
    errs = []
    with sync_playwright() as pw:

        test_name("접속 기록 화면")
        mock = MockRouter(tables={"app_users": USERS, "access_log": LOG})
        br, p, e1 = open_manage(pw, mock, "access")
        errs += e1
        ok(p.eval_on_selector("#sub-access", "e=>!e.hidden"), "접속 기록 화면이 열림")
        rows = p.eval_on_selector_all("#ac-tbody tr", "r=>r.map(t=>[...t.children].map(c=>c.textContent.trim()))")
        ok(len(rows) == 4, f"기록 4건 — {len(rows)}")
        ok(rows and rows[0][1] == "김직원" and rows[0][3] == "로그인" and rows[0][4] == "203.0.113.9",
           f"이름·한 일·접속 주소 — {rows[0] if rows else None}")
        ok(any(r[3] == "가입" for r in rows) and any(r[3] == "비밀번호 초기화" for r in rows), "가입·비밀번호 초기화도 한글로")
        ok(("access_log", True) in [(t, "order=at.desc" in u) for t, u in mock.gets if t == "access_log"], "최신 기록부터 가져옴")

        p.select_option("#ac-event", "login"); p.wait_for_timeout(200)
        ok(p.eval_on_selector_all("#ac-tbody tr", "r=>r.length") == 1, "'한 일'로 걸러 보기")
        p.select_option("#ac-event", ""); p.select_option("#ac-who", "kim@example.com"); p.wait_for_timeout(200)
        ok(p.eval_on_selector_all("#ac-tbody tr", "r=>r.length") == 2, "'사람'으로 걸러 보기")
        br.close()

        test_name("사용자 표의 '마지막 접속'")
        mock = MockRouter(tables={"app_users": USERS, "access_log": LOG})
        br, p, e5 = open_manage(pw, mock, "users")
        errs += e5
        cells = p.eval_on_selector_all("#users-tbody .u-last", "r=>r.map(c=>c.textContent.trim())")
        ok(len(cells) == 3, f"사람마다 한 칸 — {cells}")
        ok(cells and cells[1].startswith("26.12.29"), f"김직원의 마지막 로그인 — {cells[1] if len(cells) > 1 else None}")
        ok(cells and cells[0] == "기록 없음" and cells[2] == "기록 없음", f"로그인 기록이 없으면 '기록 없음' — {cells}")
        br.close()

        test_name("표가 아직 없을 때")
        mock = MockRouter(tables={"app_users": USERS}, missing={"access_log"})
        br, p, e2 = open_manage(pw, mock, "access")
        errs += e2
        txt = p.eval_on_selector("#ac-tbody", "e=>e.textContent")
        ok("access_log.sql" in txt, f"무엇을 실행해야 하는지 안내 — {txt[:60]}")
        br.close()

        test_name("비밀번호 초기화")
        mock = MockRouter(tables={"app_users": USERS, "access_log": [], "rpc": "nia-abcd2345"})
        br, p, e3 = open_manage(pw, mock, "users")
        errs += e3
        ok(p.eval_on_selector_all("#users-tbody tr:first-child .u-acct button", "b=>b.length") == 0,
           "내 계정에는 초기화·탈퇴 단추가 없음")
        p.click('#users-tbody button[data-pw="u-2"]'); p.wait_for_timeout(200)
        ok("김직원" in p.eval_on_selector(".cb-msg", "e=>e.textContent"), "누구의 비밀번호인지 확인함")
        p.click(".cb-ok"); p.wait_for_timeout(400)
        calls = [b for m, t, b in mock.writes if t == "rpc"]
        ok(calls and calls[-1] == {"target": "u-2"}, f"rpc 로 그 사람만 지정 — {calls[-1:]}")
        ok(p.eval_on_selector(".tp-code", "e=>e.textContent") == "nia-abcd2345", "임시 비밀번호를 그대로 보여 줌")
        p.click(".tp-ok"); p.wait_for_timeout(200)
        ok(p.eval_on_selector_all(".tmp-pw-ov", "e=>e.length") == 0, "창을 닫으면 다시 보이지 않음")
        br.close()

        test_name("탈퇴 처리")
        mock = MockRouter(tables={"app_users": USERS, "access_log": []})
        br, p, e4 = open_manage(pw, mock, "users")
        errs += e4
        p.click('#users-tbody button[data-del="u-2"]'); p.wait_for_timeout(200)
        sub = p.eval_on_selector(".cb-sub", "e=>e.textContent")
        ok("변경 이력은 그대로" in sub or "그대로 남고" in sub, f"무엇이 남는지 알려 줌 — {sub[:40]}")
        p.click(".cb-ok"); p.wait_for_timeout(400)
        calls = [b for m, t, b in mock.writes if t == "rpc"]
        ok(calls and calls[0] == {"target": "u-2"}, f"rpc 로 탈퇴 처리 — {calls[:1]}")
        br.close()

        test_name("로그인·로그아웃 기록")
        src = source_text()
        ok("logAccess('login')" in src, "로그인에 성공하면 기록을 남김")
        ok("await logAccess('logout')" in src, "로그아웃은 세션이 살아 있을 때 먼저 남김")
        ok("logAccess('pw_change')" in src, "비밀번호를 바꿔도 남김")
        sql = (pathlib.Path(__file__).resolve().parent.parent / "supabase" / "access_log.sql").read_text(encoding="utf-8")
        ok("auth.jwt() ->> 'email'" in sql and "auth.uid()" in sql, "누가 남기는지는 서버가 정함 (화면이 보내지 않음)")
        ok("service_role" not in sql.replace("서비스 롤 키(service_role)는 쓰지 않는다", ""), "서비스 롤 키를 쓰지 않음")
        ok("app_role() is distinct from 'admin'" in sql, "관리자만 초기화·탈퇴를 할 수 있음 (DB 에서 확인)")

        test_name("")
        ok(not errs, f"JS 오류 없음 — {errs[:2]}")
    return summary()


if __name__ == "__main__":
    sys.exit(0 if run() else 1)
