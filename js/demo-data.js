/* js/demo-data.js (체험 모드) — 서버 없이 돌아가는 합성 샘플 데이터
   js/core.js 다음에 불러온다. core.js 의 sb() 를 감싸서, 체험 모드일 때만
   네트워크 대신 이 파일이 만든 메모리 자료를 돌려준다. 나머지 8개 js 는 손대지 않는다.

   왜 sb() 한 곳만 가로채나 — 모든 화면이 결국 sb() 로만 DB 를 읽고 쓴다.
   거기만 바꾸면 대시보드·전망·입력·관리가 전부 그대로 돈다.

   여기 숫자는 전부 가짜다. 어느 기관의 실제 실적도 아니다.
   계절성(여름·겨울 전력, 겨울 가스)과 완만한 감소 추세만 흉내 냈다. */

  const DEMO = (() => {
    const KEY = 'nia-env.demo';          // 체험 모드 꺼짐/켜짐 기억
    const on = (() => {
      try {
        const p = new URLSearchParams(location.search);
        if (p.get('demo') === '1') { sessionStorage.setItem(KEY, '1'); return true; }
        if (p.get('demo') === '0') { sessionStorage.removeItem(KEY); return false; }
        return sessionStorage.getItem(KEY) === '1';
      } catch { return false; }
    })();

    /* ── 같은 숫자가 늘 나오도록 고정 난수 ─────────────────────────────
       발표 때마다 숫자가 달라지면 설명이 꼬이고, 테스트도 못 쓴다. */
    const rnd = (() => { let s = 20261211 >>> 0;
      return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s;
        t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })();
    const jit = (v, p) => v * (1 + (rnd() - 0.5) * 2 * p);   // ±p 흔들기

    // 2020년부터 만든다 — 경영평가 에너지 점수의 기준이 CONFIG.evaluation.baseYears
    // (2020·2021·2022 평균)라서, 2021년부터 만들면 2020년이 0으로 잡혀 절감률이 음수가 된다.
    const Y0 = 2020, Y1 = 2026, LAST_M = 10;   // 2026년은 10월까지만 — 연말 예측과 '빠진 칸' 을 보여 주려고
    const DECLINE = 0.975;                     // 해마다 2.5% 감소 추세
    /* 기준배출량 — 자료에서 어림잡지 않고 '재어서' 넣은 값이다.
       화면이 쓰는 연말 예측은 단순 12/10 환산이 아니라 같은 달 평균·추세를 쓰고,
       재생에너지 자가발전만큼 빼기도 한다. 그래서 여기서 어림잡은 값과 어긋났다
       (어림 1,516 → 화면은 감축률 32.9%, 즉 배출량 1,017t 으로 계산).
       자료가 고정 난수라 화면 값도 늘 같으므로, 실제로 띄워 재서 1,204 로 박았다.
         1,017t ÷ (1 − 0.155) ≒ 1,204  → 2026년 감축률 15.5% · 권장 17.4% 에 살짝 미달
       일부러 '아슬아슬한 미달' 로 뒀다. 만점이면 경고도 전망도 보여 줄 것이 없고,
       이 화면의 핵심인 '미리 알고 손쓰기' 가 드러나지 않는다.
       PLAN·DECLINE·SHAPE 를 고치면 이 값도 다시 재야 한다. */
    const CAL_BASE = 1204;

    // 월별 모양 (합이 12가 되도록 맞춘 비율)
    const SHAPE = {
      elec: [1.14, 1.05, 0.92, 0.84, 0.88, 1.02, 1.24, 1.30, 1.07, 0.85, 0.87, 1.06],
      heat: [2.15, 1.92, 1.28, 0.58, 0.22, 0.10, 0.08, 0.08, 0.14, 0.52, 1.20, 1.88],
      fuel: [0.95, 0.90, 1.05, 1.02, 1.00, 1.03, 1.08, 1.06, 0.98, 1.00, 0.97, 0.96],
      sun:  [0.62, 0.78, 1.02, 1.16, 1.26, 1.08, 0.98, 1.04, 1.12, 1.00, 0.72, 0.56],
      flat: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    };

    // 거점별 연간 사용량 (2021년 기준) — js/config.js 의 na 목록에 있는 항목은 아예 만들지 않는다
    const PLAN = {
      '대구본원':       { '전력': [2050000, 'elec'], '도시가스': [78000, 'heat'], '지역난방': [1400, 'heat'],
                          '휘발유': [7200, 'fuel'], '경유': [4800, 'fuel'], '재생에너지': [95000, 'sun'] },
      '제주글로벌센터': { '전력': [455000, 'elec'], '도시가스': [10500, 'heat'] },
      '서울사무소':     { '전력': [196000, 'elec'], '도시가스': [4600, 'heat'] },
    };
    const WASTE_PLAN = {   // 봉투 규격(L) → 월 평균 매수
      '대구본원':       { 10: 42, 20: 30, 50: 14, 75: 6 },
      '제주글로벌센터': { 10: 14, 20: 9, 50: 3 },
      '서울사무소':     { 10: 7, 20: 4 },
    };
    const WATER_PLAN = { '대구본원': 13800, '제주글로벌센터': 3100, '서울사무소': 1250 };

    const ym = (y, m) => `${y}-${String(m).padStart(2, '0')}`;
    const monthsOf = y => (y === Y1 ? LAST_M : 12);
    const iso = (y, m) => new Date(Date.UTC(y, m, 5, 3, 0, 0)).toISOString();   // 다음 달 5일에 입력한 셈

    /* ── 자료 만들기 ──────────────────────────────────────────────── */
    const T = { energy: [], waste: [], env_metrics: [], env_settings: [],
                app_users: [], record_who: [], change_log: [],
                trip_batches: [], trip_places: [] };
    let seq = 0;
    const uid = p => `${p}-${String(++seq).padStart(5, '0')}`;

    function build() {
      // 1) 에너지
      Object.entries(PLAN).forEach(([site, types]) => {
        Object.entries(types).forEach(([type, [year1, shape]]) => {
          for (let y = Y0; y <= Y1; y++) {
            const grow = type === '재생에너지' ? Math.pow(1.18, y - Y0) : Math.pow(DECLINE, y - Y0);
            const base = year1 * grow / 12;
            for (let m = 1; m <= monthsOf(y); m++) {
              const amt = jit(base * SHAPE[shape][m - 1], 0.06);
              T.energy.push({ id: uid('e'), date: ym(y, m), site, type,
                amount: Math.round(amt * 10) / 10, unit: null, note: null, ghg: null,
                created_at: iso(y, m), updated_at: iso(y, m) });
            }
          }
        });
      });

      // 2) 폐기물 (종량제 봉투)
      Object.entries(WASTE_PLAN).forEach(([site, bags]) => {
        Object.entries(bags).forEach(([size, perMonth]) => {
          for (let y = Y0; y <= Y1; y++) {
            const base = perMonth * Math.pow(DECLINE, y - Y0);
            for (let m = 1; m <= monthsOf(y); m++) {
              const qty = Math.max(1, Math.round(jit(base, 0.18)));
              const kg = +size * qty * 0.174;                      // WASTE_KG_PER_L
              T.waste.push({ id: uid('w'), date: ym(y, m), site, bag_size: +size, qty,
                weight_kg: Math.round(kg * 100) / 100, weight_ton: Math.round(kg / 1000 * 1e6) / 1e6,
                note: null, ghg: null, created_at: iso(y, m), updated_at: iso(y, m) });
            }
          }
        });
      });

      // 3) 기타 지표 — 용수(월별) · 차량·PUE·클라우드(연말)
      Object.entries(WATER_PLAN).forEach(([site, year1]) => {
        for (let y = Y0; y <= Y1; y++) {
          const base = year1 * Math.pow(DECLINE, y - Y0) / 12;
          for (let m = 1; m <= monthsOf(y); m++)
            T.env_metrics.push({ id: uid('m'), period: ym(y, m), site, item: '용수',
              value: Math.round(jit(base, 0.09) * 10) / 10, unit: '㎥', note: null,
              created_at: iso(y, m), updated_at: iso(y, m) });
        }
      });
      const HEAD = '대구본원';
      for (let y = Y0; y <= Y1; y++) {
        const n = y - Y0;
        const yearly = [
          ['업무용 차량', 18 - (n > 2 ? 1 : 0), '대'],
          ['친환경차', Math.min(18, 3 + n * 2), '대'],                       // 전환율이 해마다 오르는 모습
          ['데이터센터 총 전력', Math.round(520000 * Math.pow(0.985, n)), 'kWh'],
          ['IT 장비 전력', Math.round(330000 * Math.pow(0.99, n)), 'kWh'],
          ['운영 정보시스템', 42, '개'],
          ['클라우드 전환 시스템', Math.min(36, 5 + n * 5), '개'],   // 42개 중 36개 — 딱 100%면 '남은 일' 이 안 보인다
        ];
        yearly.forEach(([item, value, unit]) =>
          T.env_metrics.push({ id: uid('m'), period: String(y), site: HEAD, item, value, unit, note: null,
            created_at: iso(y, 11), updated_at: iso(y, 11) }));
      }

      // 4) 설정 — 기준배출량은 '해마다 아슬아슬하게 못 미치는' 모습이 되도록 자료에서 거꾸로 잡는다
      const ghgOf = r => (CONFIG.factors[r.type]?.factor || 0) * r.amount;
      const efOf = s => (CONFIG.sites.find(x => x.name === s) || {}).wasteEF || 0;
      const yearTotal = y => {
        const e = T.energy.filter(r => r.date.startsWith(String(y))).reduce((a, r) => a + ghgOf(r), 0);
        const w = T.waste.filter(r => r.date.startsWith(String(y))).reduce((a, r) => a + r.weight_ton * efOf(r.site), 0);
        return e + w;
      };
      const est26 = yearTotal(2026) * 12 / LAST_M;          // 10개월 실적 → 연말 추정
      const base = CAL_BASE || Math.round(est26 / (1 - 0.155));
      const ghgBase = {}; for (let y = 2024; y <= 2030; y++) ghgBase[y] = base;

      const put = (key, value) => T.env_settings.push({ key, value, updated_at: iso(2026, 10) });
      put('closed_years', ['2021', '2022', '2023', '2024']);
      put('ghg_base', ghgBase);
      put('solar_plants', [
        { site: HEAD, name: '본관 옥상', kw: 98, since: '2021-06' },
        { site: HEAD, name: '주차장 캐노피', kw: 54, since: '2024-03' },
      ]);
      put('na_cells', []);

      // 5) 사용자 · 입력자 이력 — 체험용 한 명
      T.app_users.push({ user_id: 'demo-user', email: 'demo@example.com', name: '체험 사용자',
        dept: '환경경영팀', role: 'admin', created_at: iso(2021, 0) });

      // 6) 변경 이력 — 화면이 비어 보이지 않게 최근 몇 줄만
      const log = [
        ['energy', 'UPDATE', '2026-10 대구본원 전력', '사용량', '171,204', '171,980'],
        ['waste', 'INSERT', '2026-10 제주글로벌센터 20L', '수량', null, '9'],
        ['env_metrics', 'UPDATE', '2026 대구본원 클라우드 전환 시스템', '값', '36', '42'],
        ['energy', 'UPDATE', '2026-09 서울사무소 도시가스', '사용량', '402.5', '398.1'],
      ];
      log.forEach(([tb, ac, rec, col, o, n], i) =>
        T.change_log.push({ id: i + 1, changed_at: new Date(Date.UTC(2026, 10, 12 - i * 3, 2, 0)).toISOString(),
          table_name: tb, action: ac, record_id: rec, column_name: col,
          old_value: o, new_value: n, changed_by: 'demo@example.com', changed_by_name: '체험 사용자' }));
    }

    /* ── 작은 PostgREST — sb() 가 보내는 질의문을 메모리에서 흉내 낸다 ── */
    const CMP = {
      eq: (a, b) => String(a) === b, neq: (a, b) => String(a) !== b,
      gt: (a, b) => +a > +b, gte: (a, b) => +a >= +b, lt: (a, b) => +a < +b, lte: (a, b) => +a <= +b,
      like: (a, b) => new RegExp('^' + b.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*') + '$').test(String(a)),
      is: (a, b) => (b === 'null' ? a == null : b === 'true' ? a === true : a === false),
      in: (a, b) => b.replace(/^\(|\)$/g, '').split(',').map(s => s.replace(/^"|"$/g, '')).includes(String(a)),
    };
    function run(table, query) {
      let rows = (T[table] || []).slice();
      const q = new URLSearchParams((query || '').replace(/^\?/, ''));
      let limit = null, offset = 0, order = null;
      for (const [k, v] of q.entries()) {
        if (k === 'select') continue;
        if (k === 'limit') { limit = +v; continue; }
        if (k === 'offset') { offset = +v; continue; }
        if (k === 'order') { order = v; continue; }
        if (k === 'on_conflict') continue;
        const m = /^([a-z]+)\.(.*)$/s.exec(v);
        if (!m || !CMP[m[1]]) continue;
        rows = rows.filter(r => CMP[m[1]](r[k], m[2]));
      }
      if (order) {
        const keys = order.split(',').map(s => { const [c, ...o] = s.split('.'); return { c, desc: o.includes('desc') }; });
        rows.sort((a, b) => {
          for (const { c, desc } of keys) {
            const x = a[c], y = b[c];
            if (x === y) continue;
            const r = (x == null) ? -1 : (y == null) ? 1 : (x < y ? -1 : 1);
            return desc ? -r : r;
          }
          return 0;
        });
      }
      return rows.slice(offset, limit == null ? undefined : offset + limit);
    }

    const KEYOF = { energy: ['date', 'site', 'type'], waste: ['date', 'site', 'bag_size'],
                    env_metrics: ['period', 'site', 'item'], env_settings: ['key'], app_users: ['user_id'] };
    const sameKey = (t, a, b) => (KEYOF[t] || []).every(k => String(a[k]) === String(b[k]));

    function write(method, table, query, body) {
      const list = (T[table] ||= []);
      const now = new Date().toISOString();
      if (method === 'POST') {
        const rows = [].concat(body).map(o => ({ ...o }));
        const out = [];
        rows.forEach(o => {
          const i = KEYOF[table] ? list.findIndex(r => sameKey(table, r, o)) : -1;
          if (i >= 0) { Object.assign(list[i], o, { updated_at: now }); out.push(list[i]); }   // upsert
          else { const r = { id: o.id || uid('n'), created_at: now, updated_at: now, ...o }; list.push(r); out.push(r); }
        });
        return out;
      }
      if (method === 'PATCH') {
        const hit = run(table, query);
        hit.forEach(r => Object.assign(r, body, { updated_at: now }));
        return hit;
      }
      if (method === 'DELETE') {
        const hit = new Set(run(table, query));
        T[table] = list.filter(r => !hit.has(r));
        return [];
      }
      return [];
    }

    /* ── 체험용 로그인 상태 ──────────────────────────────────────────
       core.js 의 loadSession() 은 localStorage 만 본다. 거기에 가짜 토큰을
       넣어 두면 로그인한 것처럼 돌아간다 — core.js 를 고치지 않아도 된다.
       app_users 조회는 아래 sb 가로채기가 받아서 '체험 사용자' 를 돌려준다. */
    function fakeLogin() {
      try {
        localStorage.setItem('nia-env.auth', JSON.stringify({
          access_token: 'demo-access-token', refresh_token: 'demo-refresh-token',
          expires_at: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 3650,
          user: { id: 'demo-user', email: 'demo@example.com' },
        }));
      } catch { /* 저장 못 해도 이번 창에서는 동작 */ }
    }
    function clearLogin() { try { localStorage.removeItem('nia-env.auth'); } catch { /* 무시 */ } }

    /* ── 켜고 끄기 ──────────────────────────────────────────────── */
    const enter = () => { try { sessionStorage.setItem(KEY, '1'); } catch { /* 무시 */ }
      const u = new URL(location.href); u.searchParams.set('demo', '1'); location.replace(u); };
    const exit = () => { try { sessionStorage.removeItem(KEY); } catch { /* 무시 */ } clearLogin();
      const u = new URL(location.href); u.searchParams.delete('demo'); location.replace(u); };

    if (on) { build(); fakeLogin(); }

    return { on, enter, exit, run, write, tables: T };
  })();

  /* ── sb() 가로채기 — 체험 모드일 때만 ────────────────────────────── */
  if (DEMO.on) {
    sb = async function (method, table, query = '', body = null) {
      await new Promise(r => setTimeout(r, 35));            // 불러오는 느낌만 조금
      if (method === 'GET' || method === 'HEAD') return DEMO.run(table, query);
      return DEMO.write(method, table, query, body);
    };
    // 기상 자료(냉난방도일)는 바깥 API 라 체험 모드에서는 부르지 않는다.
    // 없으면 '같은 달 평균' 만으로 예측하도록 이미 되어 있다 (js/core.js 의 예측 부분).
    try { fetchWeatherData = async () => null; } catch { /* const 로 묶여 있으면 그대로 두고, 실패해도 예측은 돈다 */ }
  }

  /* ── 단추 연결 ──────────────────────────────────────────────────
     이 파일은 index.html 아래쪽(core.js 다음)에서 불러오므로 DOM 은 이미 있다. */
  (() => {
    // 들어오는 길 두 군데 — 서버 연결 실패 화면과 로그인 화면
    ['btn-demo', 'auth-demo-btn'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('click', () => DEMO.enter());
    });
    const outBtn = document.getElementById('btn-demo-out');
    if (outBtn) outBtn.addEventListener('click', () => DEMO.exit());
    const bar = document.getElementById('demo-bar');
    if (bar && DEMO.on) bar.hidden = false;
    // 기존 '데모 데이터입니다' 안내는 '이 숫자는 만든 기관의 실제 자료' 라는 뜻이라
    // 체험 모드와 정반대를 말한다. core.js 가 부팅 중에 그 띠를 다시 켜므로
    // JS 로 숨기면 되살아난다 → 뿌리에 표시만 남기고 감추는 일은 CSS 가 맡는다.
    if (DEMO.on) document.documentElement.classList.add('is-demo');
  })();
