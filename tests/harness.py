"""
NIA 환경경영 대시보드 — 공통 테스트 하네스
Playwright headless + Supabase mock routing
"""
import json, re, sys, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
HTML = str(ROOT / "index.html")
def asset_files():
    """index.html 이 불러오는 우리 css·js (?v= 붙은 것), 불러오는 순서대로"""
    html = (ROOT / "index.html").read_text(encoding="utf-8")
    return re.findall(r'(?:href|src)="((?:css|js)/[^"?]+)\?v=', html)


def source_text():
    """소스 검사용: index.html 과 나눠 둔 css·js 를 이어 붙인 원문"""
    return "\n".join((ROOT / f).read_text(encoding="utf-8") for f in ["index.html", *asset_files()])
TS = "2026-09-01T00:00:00+00:00"


# ─── 데이터 헬퍼 ───────────────────────────────────
def erow(i, date, site, typ, amount, ghg=0):
    return dict(id=f"e{i}", date=date, site=site, type=typ,
                amount=amount, ghg=ghg, created_at=TS)

def wrow(i, date, site, ton):
    return dict(id=f"w{i}", date=date, site=site, bag_size=100,
                qty=round(ton * 1000 / 0.174 / 100),
                weight_kg=ton * 1000, weight_ton=ton,
                scope="Scope 3", created_at=TS)


# ─── Mock 라우터 ───────────────────────────────────
class MockRouter:
    """Supabase REST / Auth / 외부 API 가로채기"""

    def __init__(self, energy=None, waste=None, settings=None, metrics=None,
                 tables=None, missing=(), functions=None):
        self.tables = {
            "energy": energy or [],
            "waste": waste or [],
            "env_settings": settings or [],
            "env_metrics": metrics or [],
        }
        self.tables.update(tables or {})   # 그 밖의 표 (app_users · trip_batches 등)
        self.missing = set(missing)        # 아직 만들지 않은 표 → 404 (SQL 실행 전 상태)
        self.functions = functions or {}   # Edge Function 이름 → (status, 응답 dict) 또는 본문을 받아 그 쌍을 돌려주는 함수
        self.gets = []                     # REST GET 요청 (표, URL)
        self.writes = []                   # POST·PATCH 요청 (method, 표, 본문)
        self.calls = []                    # Edge Function 호출 (이름, 본문)
        self.deletes = []          # DELETE 요청 URL 수집
        self.hold_energy = False   # True 면 /energy 응답을 보류 (스켈레톤 테스트)
        self._held = []

    def _body(self, url):
        m = re.search(r"/rest/v1/([a-z_]+)", url)
        if not m:
            return "[]"
        rows = self.tables.get(m.group(1), [])
        # limit·offset 이 있으면 그만큼만 (1,000줄씩 끝까지 읽는 코드 검증용)
        lim, off = re.search(r"[?&]limit=(\d+)", url), re.search(r"[?&]offset=(\d+)", url)
        if lim:
            start = int(off.group(1)) if off else 0
            rows = rows[start:start + int(lim.group(1))]
        return json.dumps(rows, ensure_ascii=False)

    def _ok(self, req):
        req.fulfill(
            status=200,
            content_type="application/json",
            headers={"access-control-allow-origin": "*"},
            body=self._body(req.request.url),
        )

    def route(self, req):
        url = req.request.url

        # Supabase Edge Function — 2026-11-26 이후 앱은 Edge Function 을 부르지 않는다(유료 AI 호출 제거).
        #  가로채기를 남겨 둔 이유: mock.calls 가 비어 있는지로 '유료 API 를 부르지 않는다'를 테스트가 증명한다
        m = re.search(r"supabase\.co/functions/v1/([a-z-]+)", url)
        if m:
            if req.request.method == "OPTIONS":
                req.fulfill(status=204, headers={"access-control-allow-origin": "*", "access-control-allow-headers": "*"}, body="")
                return
            self.calls.append((m.group(1), req.request.post_data_json))
            fn = self.functions.get(m.group(1), (404, {"message": "not found"}))
            status, body = fn(req.request.post_data_json) if callable(fn) else fn
            req.fulfill(status=status, content_type="application/json",
                        headers={"access-control-allow-origin": "*"}, body=json.dumps(body, ensure_ascii=False))
            return

        # Supabase REST
        if "supabase.co/rest" in url:
            m = re.search(r"/rest/v1/([a-z_]+)", url)
            table = m.group(1) if m else ""
            if req.request.method == "OPTIONS":
                req.fulfill(status=204, headers={"access-control-allow-origin": "*", "access-control-allow-headers": "*",
                                                 "access-control-allow-methods": "*"}, body="")
                return
            if table in self.missing:
                req.fulfill(status=404, content_type="application/json", headers={"access-control-allow-origin": "*"},
                            body=json.dumps({"code": "PGRST205", "message": f"Could not find the table 'public.{table}' in the schema cache"}))
                return
            if req.request.method == "GET":
                self.gets.append((table, url))
            if req.request.method in ("POST", "PATCH"):
                self.writes.append((req.request.method, table, req.request.post_data_json))
            if req.request.method == "DELETE":
                self.deletes.append(url)
                req.fulfill(status=204, body="")
                return
            if self.hold_energy and "/energy" in url:
                self._held.append(req)
                return
            self._ok(req)
            return

        # Supabase Auth
        if "supabase.co/auth" in url:
            req.fulfill(status=200, content_type="application/json", body="{}")
            return

        # 외부 API (날씨, 폰트)
        if any(x in url for x in ("open-meteo", "fonts.goog", "fonts.gstatic")):
            req.fulfill(status=200, content_type="application/json", body="{}")
            return

        req.continue_()

    def release_energy(self):
        """보류된 /energy 응답 모두 전송"""
        self.hold_energy = False
        for r in self._held:
            self._ok(r)
        self._held.clear()


# ─── 브라우저 + 페이지 열기 ──────────────────────────
def open_page(pw, mock, *, width=1280, height=900, accept_downloads=False,
              device_scale_factor=1, wait_load=True, init_script=None):
    """Chromium 열고 index.html 로드. (br, ctx, page, errors) 반환"""
    br = pw.chromium.launch()
    opts = dict(viewport={"width": width, "height": height},
                locale="ko-KR", timezone_id="Asia/Seoul",
                device_scale_factor=device_scale_factor)
    if accept_downloads:
        opts["accept_downloads"] = True
    ctx = br.new_context(**opts)
    ctx.route("**/*", mock.route)
    if init_script:
        ctx.add_init_script(init_script)
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto("file://" + HTML)
    if wait_load:
        page.wait_for_function(
            "getComputedStyle(document.getElementById('loading')).display==='none'",
            timeout=15000,
        )
        page.wait_for_timeout(600)
    return br, ctx, page, errors


# ─── 로그인 흉내 ───────────────────────────────────
def sign_in(page, role="admin", name="테스트 관리자", email="test@example.com"):
    """로그인한 상태로 만든다.

    원본 CSV 내려받기·보고서 문구 복사는 로그인해야 쓸 수 있다
    (docs/decisions/001-공개-범위.md). 서버를 거치지 않고 화면 쪽 상태만 세운다.
    """
    page.evaluate(
        """([role, name, email]) => {
            session = { access_token: 'test-token', refresh_token: 'test-refresh',
                        expires_at: Date.now() / 1000 + 3600,
                        user: { id: 'u-test', email } };
            me = { user_id: 'u-test', email, name, dept: '', role, approved_by: 'u-admin' };
            applyRole();
        }""",
        [role, name, email],
    )
    page.wait_for_timeout(100)


# ─── 어서션 유틸 ───────────────────────────────────
_pass = 0
_fail = 0
_current_test = ""


def test_name(name):
    global _current_test
    _current_test = name


def ok(cond, msg=""):
    global _pass, _fail
    label = f"  [{_current_test}] {msg}" if _current_test else f"  {msg}"
    if cond:
        _pass += 1
        print(f"  PASS {label}")
    else:
        _fail += 1
        print(f"  FAIL {label}")


def near(actual, expected, tol=0.05, msg=""):
    """숫자 근사치 비교"""
    if actual is None:
        ok(False, f"{msg} — got None, expected ~{expected}")
        return
    ok(abs(actual - expected) <= tol,
       f"{msg} — got {actual}, expected ~{expected}")


def summary():
    total = _pass + _fail
    print(f"\n  Result: {_pass}/{total} passed, {_fail} failed")
    return _fail == 0


def num_from(page, sel):
    """셀렉터의 텍스트에서 첫 번째 숫자 추출"""
    txt = page.text_content(sel) or ""
    m = re.search(r"[\d,.]+", txt)
    return float(m.group().replace(",", "")) if m else None
