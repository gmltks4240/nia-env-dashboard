"""
기상연동 예측 모델 검증 — index.html 의 @model-start … @model-end 블록을 그대로 꺼내
성질을 아는 표본에 돌려 본다. (화면을 띄우지 않고 모델 코드만 평가)

모델:  pred[m] = (같은 달 평균(학습연도) × 추세 + kH·ΔHDD + kC·ΔCDD) × 올해 수준
       올해 수준 = 올해 입력된 달의 실적 합 ÷ 같은 식으로 낸 값의 합 (0.7~1.3)
전력:  기온 가중치 모델 forecastWeights — 사용량 = 하루 기본량(해마다) × 일수 + wH·난방도일(bH) + wC·냉방도일(bC)
"""
import pathlib
import re

from playwright.sync_api import sync_playwright

import harness as H

HTML = pathlib.Path(__file__).resolve().parent.parent / "index.html"
MOS = [f"{m:02d}" for m in range(1, 13)]


def model_source():
    """js/app.js 에서 모델 순수 함수만 꺼낸다."""
    src = H.source_text()
    m = re.search(r"/\* @model-start.*?\*/(.*?)/\* @model-end \*/", src, re.S)
    assert m, "@model-start … @model-end 블록을 찾지 못했습니다"
    return m.group(1)


# ─── 표본 만들기 ──────────────────────────────────
# 월별 냉난방도일 (기준 18℃) — 대구 비슷한 계절성
HDD = [520, 430, 300, 110, 15, 0, 0, 0, 0, 90, 290, 470]
CDD = [0, 0, 0, 5, 60, 140, 260, 250, 120, 15, 0, 0]


def make_wx(years, hdd_scale=None):
    """{'YYYY-MM': {hdd, cdd, full}}  · hdd_scale: 연도별 배율 (추위 변동)"""
    wx = {}
    for y in years:
        s = (hdd_scale or {}).get(y, 1.0)
        for i, m in enumerate(MOS):
            wx[f"{y}-{m}"] = {"hdd": HDD[i] * s, "cdd": CDD[i], "full": True}
    return wx


def make_hist(years, base=800_000, kh=0.0, kc=0.0, yearly=1.0, hdd_scale=None):
    """사용량 = base·(연도 배율) + kh·HDD + kc·CDD"""
    hist = {}
    for n, y in enumerate(years):
        s = (hdd_scale or {}).get(y, 1.0)
        for i, m in enumerate(MOS):
            hist[f"{y}-{m}"] = base * (yearly ** n) + kh * HDD[i] * s + kc * CDD[i]
    return hist


def run_model(page, hist, wx, train_years, cur_year, use_wx):
    return page.evaluate(
        """([hist, wx, train, cur, useWx]) =>
             { const r = forecastMonthly(hist, wx, train, cur, useWx);
               return { pred: r.map(x => x.pred), kH: r.kH, kC: r.kC, yrRate: r.yrRate,
                        lvRate: r.lvRate, lvN: r.lvN }; }""",
        [hist, wx, train_years, cur_year, use_wx],
    )


# ─── 기온 가중치 모델 표본 ──────────────────────────
# 달마다 일평균기온이 (평균 ± 4℃) 로 고르게 퍼진 가짜 날씨 → 기준온도별 냉난방도일
TMEAN = [1, 3, 8, 14, 19, 23, 27, 28, 23, 16, 9, 2]
BASES = [8, 10, 12, 14, 16, 18, 20, 22, 24, 26]


def dim(y, m):
    import calendar
    return calendar.monthrange(int(y), int(m))[1]


def make_wx_daily(years, shift=None):
    """{'YYYY-MM': {hdd, cdd, full, hb[], cb[]}} · shift: 연도별 기온 차(℃)"""
    wx = {}
    for y in years:
        d = (shift or {}).get(y, 0.0)
        for i, m in enumerate(MOS):
            n = dim(y, m)
            temps = [TMEAN[i] + d + (-4 + 8 * k / (n - 1)) for k in range(n)]
            hb = [sum(max(0, b - t) for t in temps) for b in BASES]
            cb = [sum(max(0, t - b) for t in temps) for b in BASES]
            wx[f"{y}-{m}"] = {"hdd": hb[5], "cdd": cb[5], "full": True, "hb": hb, "cb": cb}
    return wx


def make_hist_w(years, wx, base, wh=90.0, bh=14, wc=160.0, bc=16):
    """사용량 = 하루 기본량(연도별) × 일수 + wh·난방도일(bh) + wc·냉방도일(bc)"""
    jh, jc = BASES.index(bh), BASES.index(bc)
    return {f"{y}-{m}": base[y] * dim(y, m) + wh * wx[f"{y}-{m}"]["hb"][jh] + wc * wx[f"{y}-{m}"]["cb"][jc]
            for y in years for m in MOS}


def run_weights(page, hist, wx, cur_year):
    return page.evaluate(
        """([hist, wx, cur]) => { const r = forecastWeights(hist, wx, cur);
             return r && { pred: r.map(x => x.pred), wH: r.wH, wC: r.wC, bH: r.bH, bC: r.bC,
                           base: r.base, baseFrom: r.baseFrom, years: r.years, r2: r.r2 }; }""",
        [hist, wx, cur_year],
    )


def pct_err(pred, truth):
    """평균 절대 퍼센트 오차 (MAPE, %)"""
    xs = [abs(p - t) / t * 100 for p, t in zip(pred, truth) if p is not None and t]
    return sum(xs) / len(xs) if xs else None


def run():
    page_src = model_source()
    with sync_playwright() as pw:
        br = pw.chromium.launch()
        page = br.new_page()
        page.set_content("<!doctype html><title>model</title>")
        page.add_script_tag(content=page_src)

        # ── 1. 해마다 똑같으면 그대로 맞혀야 한다 ──
        H.test_name("일정한 사용량")
        yrs = ["2024", "2025"]
        hist = make_hist(yrs)
        wx = make_wx(yrs + ["2026"])
        r = run_model(page, hist, wx, yrs, "2026", True)
        H.ok(all(p is not None for p in r["pred"]), f"12개월 모두 예측 — {sum(p is not None for p in r['pred'])}개")
        H.ok(pct_err(r["pred"], [800_000] * 12) < 0.01,
             f"오차 거의 0 — MAPE {pct_err(r['pred'], [800_000]*12):.4f}%")

        # ── 2. 기온이 끌고 가는 사용량이면 민감도를 되찾아야 한다 ──
        H.test_name("기온 민감도 복원")
        yrs = ["2024", "2025"]
        scale = {"2024": 0.85, "2025": 1.15}      # 학습연도끼리 추위가 달라야 기울기가 보임
        hist = make_hist(yrs, base=500_000, kh=300, hdd_scale=scale)
        wx = make_wx(yrs + ["2026"], hdd_scale=scale)
        r = run_model(page, hist, wx, yrs, "2026", True)
        H.ok(abs(r["kH"] - 300) / 300 < 0.05, f"kH ≈ 300 — got {r['kH']:.1f}")
        H.ok(r["kC"] < 1, f"kC ≈ 0 (냉방 영향 없음) — got {r['kC']:.2f}")

        # ── 2-b. 추위가 심했던 해를 '늘어나는 추세'로 오해하면 안 된다 ──
        #        (2025년이 2024년보다 추워서 총량은 늘었지만, 실제 추세는 없음)
        H.test_name("날씨를 추세로 오해하지 않기")
        H.ok(abs(r["yrRate"] - 1) < 0.01,
             f"연변화율 ≈ 1.00 — got {r['yrRate']:.4f} (날씨 몫을 빼고 계산)")

        # ── 3. 날씨 보정을 끄면 기울기가 0이고 같은 달 평균이 바탕이 된다 ──
        H.test_name("날씨 보정 끄기")
        flat_y = ["2024", "2025"]
        flat_h = make_hist(flat_y)                      # 추세도 날씨 변동도 없는 자료
        flat_w = make_wx(flat_y + ["2026"])
        r = run_model(page, flat_h, flat_w, flat_y, "2026", False)
        H.ok(r["kH"] == 0 and r["kC"] == 0, f"기울기 0 — kH {r['kH']}, kC {r['kC']}")
        exp = [(flat_h[f"2024-{m}"] + flat_h[f"2025-{m}"]) / 2 for m in MOS]
        H.ok(pct_err(r["pred"], exp) < 0.01, "같은 달 평균과 일치")

        # ── 4. 실적이 있는 달은 예측하지 않는다 ──
        H.test_name("실적 있는 달")
        yrs = ["2024", "2025"]
        hist = make_hist(yrs)
        hist["2026-01"] = 777_000
        wx = make_wx(yrs + ["2026"])
        r = run_model(page, hist, wx, yrs, "2026", True)
        H.ok(r["pred"][0] is None, f"1월은 예측 없음 — got {r['pred'][0]}")
        H.ok(r["pred"][1] is not None, "2월은 예측 있음")

        # ── 5. 감축 추세가 있을 때 (이 기관의 실제 상황) ──
        H.test_name("감축 추세")
        yrs = ["2024", "2025"]
        drop = 0.92                                  # 해마다 8% 감축 중
        hist = make_hist(yrs, base=800_000, yearly=drop)
        wx = make_wx(yrs + ["2026"])
        r = run_model(page, hist, wx, yrs, "2026", True)
        truth = [800_000 * drop ** 2] * 12           # 추세가 이어지면 2026년 실제값
        got = r["pred"][0]
        bias = (got - truth[0]) / truth[0] * 100
        H.ok(True, f"2026 실제(추세 유지) {truth[0]:,.0f} · 모델 예측 {got:,.0f}")
        H.ok(abs(bias) < 2.0,
             f"추세 반영 오차 2% 이내 — 실제로는 {bias:+.1f}% (양수 = 과대예측)")
        H.ok(abs(r["yrRate"] - drop) < 0.005, f"연변화율 ≈ {drop} — got {r['yrRate']:.4f}")

        # ── 6. 날씨와 무관한 항목(차량연료·재생에너지)도 추세는 따라가야 한다 ──
        H.test_name("추세 — 날씨 보정 없는 항목")
        r = run_model(page, hist, wx, yrs, "2026", False)
        bias = (r["pred"][0] - truth[0]) / truth[0] * 100
        H.ok(abs(bias) < 2.0, f"추세 반영 오차 2% 이내 — {bias:+.1f}%")

        # ── 7. 자료가 튀어도 예측이 멀리 가지 않아야 한다 (추세 상한) ──
        H.test_name("추세 상한")
        yrs = ["2024", "2025"]
        hist = make_hist(yrs, base=800_000, yearly=0.3)   # 1년 만에 70% 급감 = 자료 이상
        wx = make_wx(yrs + ["2026"])
        r = run_model(page, hist, wx, yrs, "2026", True)
        H.ok(r["yrRate"] >= 0.85 - 1e-9, f"연변화율이 0.85 아래로 안 내려감 — got {r['yrRate']:.4f}")
        H.ok(r["pred"][0] > 0, f"예측이 0으로 붕괴하지 않음 — {r['pred'][0]:,.0f}")

        # ── 8. 학습연도가 한 해뿐이면 추세를 쓰지 않는다 ──
        H.test_name("학습연도 1개")
        r = run_model(page, make_hist(["2025"]), make_wx(["2025", "2026"]), ["2025"], "2026", True)
        H.ok(r["yrRate"] == 1, f"연변화율 1 고정 — got {r['yrRate']}")
        H.ok(pct_err(r["pred"], [800_000] * 12) < 0.01, "작년 값 그대로")

        # ── 9. 올해 수준 보정: 올해가 평소보다 10% 적으면 남은 달도 10% 적게 ──
        #        (태양광 증설처럼 해가 바뀌며 생긴 변화 — docs/decisions/200)
        H.test_name("올해 수준 보정")
        yrs = ["2024", "2025"]
        hist = make_hist(yrs)                              # 해마다 800,000 그대로
        for m in ["01", "02", "03"]:
            hist[f"2026-{m}"] = 720_000                    # 올해는 석 달째 10% 적음
        wx = make_wx(yrs + ["2026"])
        r = run_model(page, hist, wx, yrs, "2026", True)
        H.ok(r["lvN"] == 3, f"견준 달 3개 — got {r['lvN']}")
        H.ok(abs(r["lvRate"] - 0.9) < 0.001, f"올해 수준 0.90 — got {r['lvRate']:.4f}")
        H.ok(abs(r["pred"][3] - 720_000) / 720_000 < 0.001, f"4월 예측 720,000 — got {r['pred'][3]:,.0f}")
        H.ok(all(p is None for p in r["pred"][:3]), "입력된 1~3월은 예측하지 않음")

        # ── 10. 올해 수준도 상한이 있다 (한 달 자료가 튀어도 남은 달이 무너지지 않게) ──
        H.test_name("올해 수준 상한")
        hist = make_hist(yrs)
        hist["2026-01"] = 100_000                          # 입력 실수로 보이는 값
        r = run_model(page, hist, wx, yrs, "2026", True)
        H.ok(abs(r["lvRate"] - 0.7) < 1e-9, f"0.7 아래로 안 내려감 — got {r['lvRate']:.4f}")
        hist["2026-01"] = 5_000_000
        r = run_model(page, hist, wx, yrs, "2026", True)
        H.ok(abs(r["lvRate"] - 1.3) < 1e-9, f"1.3 위로 안 올라감 — got {r['lvRate']:.4f}")

        # ── 11. 올해 입력이 없으면 보정하지 않는다 ──
        H.test_name("올해 입력 없음")
        r = run_model(page, make_hist(yrs), wx, yrs, "2026", True)
        H.ok(r["lvRate"] == 1 and r["lvN"] == 0, f"배수 1 · 견준 달 0 — got {r['lvRate']}, {r['lvN']}")

        # ── 12. 기온 가중치 모델: 가중치·기준온도를 되찾는다 ──
        H.test_name("가중치 모델 — 가중치 되찾기")
        yrs = [str(y) for y in range(2019, 2026)]
        shift = {"2020": 1.5, "2021": -1.0, "2023": 2.0, "2024": -1.5}      # 해마다 덥고 추운 정도가 다름
        wx = make_wx_daily(yrs + ["2026"], shift)
        base = {y: 5000 for y in yrs}
        base.update({"2023": 4000, "2024": 4000, "2025": 4000})            # 2023년 태양광처럼 수준이 한 번 내려감
        hist = make_hist_w(yrs, wx, base)
        r = run_weights(page, hist, wx, "2026")
        H.ok(r is not None, "결과가 나옴")
        H.ok(r["bH"] == 14 and r["bC"] == 16, f"기준온도 14℃·16℃ — got {r['bH']}, {r['bC']}")
        H.ok(abs(r["wH"] - 90) < 0.5 and abs(r["wC"] - 160) < 0.5, f"가중치 90·160 — got {r['wH']:.2f}, {r['wC']:.2f}")
        H.ok(r["r2"] > 0.999, f"설명력 ≈ 1 — got {r['r2']:.4f}")
        # 수준이 내려간 게 가중치를 오염시키지 않았고, 입력 전이면 작년 기본량을 씀
        H.ok(r["baseFrom"] == "last" and abs(r["base"] - 4000) < 1, f"올해 입력 전 → 작년 기본량 4,000 — got {r['base']:.1f}")

        # ── 13. 올해 입력된 달로 기본량을 다시 잡는다 ──
        H.test_name("가중치 모델 — 올해 기본량")
        cur = make_hist_w(["2026"], wx, {"2026": 3500})                     # 올해는 더 줄었음
        h2 = dict(hist)
        for m in ["01", "02", "03"]:
            h2[f"2026-{m}"] = cur[f"2026-{m}"]
        r = run_weights(page, h2, wx, "2026")
        H.ok(r["baseFrom"] == "cur" and abs(r["base"] - 3500) < 1, f"올해 기본량 3,500 — got {r['base']:.1f}")
        # 남은 달은 평년 기온으로 예측 — 올해 실제 기온이 평년과 같으면 정확히 맞아야 함
        H.ok(all(p is None for p in r["pred"][:3]), "입력된 1~3월은 예측하지 않음")
        H.ok(r["pred"][7] is not None and r["pred"][7] > 0, "8월 예측이 나옴")

        # ── 14. 자료가 모자라면 null (같은 달 평균 모델로 넘어가게) ──
        H.test_name("가중치 모델 — 자료 부족")
        one = make_hist_w(["2025"], wx, {"2025": 4000})
        H.ok(run_weights(page, one, wx, "2026") is None, "12달 다 있는 해가 1개면 null")
        part = dict(hist)
        for m in ["01", "02", "03", "04"]:
            part.pop(f"2019-{m}")                                         # 입주 첫해처럼 띄엄띄엄
        r = run_weights(page, part, wx, "2026")
        H.ok(r is not None and "2019" not in r["years"], f"12달이 다 없는 해는 학습에서 뺌 — {r and r['years'][0]}")
        H.ok(run_weights(page, hist, None, "2026") is None, "날씨가 없으면 null")

        br.close()
    return H.summary()
