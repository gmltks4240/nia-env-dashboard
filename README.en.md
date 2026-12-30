# Environmental Management Dashboard

**[한국어](README.md)** · English

A greenhouse-gas and energy accounting dashboard for public-sector organizations.
Enter monthly utility figures — electricity, gas, district heating, vehicle fuel, waste —
and it converts them to tCO₂eq, scores them against reduction targets, and tells you
**whether you are on track to miss this year's target while you can still do something about it.**

Built and used at the **National Information Society Agency (NIA)**, South Korea.
Open-sourced so that other organizations under the same regime can adopt it.

### **[→ Open the live demo](https://gmltks4240.github.io/nia-env-dashboard/)** · no install, no signup

<sub>**[→ Try it with sample data](https://gmltks4240.github.io/nia-env-dashboard/?demo=1)**
— the whole dashboard, no sign-in, no server (synthetic numbers; nothing is saved).<br>
Too much at once? → **[30-second calculator](https://gmltks4240.github.io/nia-env-dashboard/simulator.html)**
— three numbers tell you whether you hit your 2030 target, and what it would take if you don't.</sub>

| | |
|---|---|
| ![Home — evaluation score](img/screenshots/1-main.png) | ![This year — emissions vs. target](img/screenshots/2-current.png) |
| **Home** — your evaluation score, right now | **This year** — usage and emissions against target |
| ![Outlook — 2030/2050 target tracking](img/screenshots/3-outlook.png) | ![Calculation basis](img/screenshots/4-basis.png) |
| **Outlook** — will you hit the 2030 and 2050 targets at this rate | **Basis** — click any number to unfold how it was derived |
| ![Data entry](img/screenshots/5-input.png) | ![Data management](img/screenshots/6-manage.png) |
| 🔒 **Entry** — which site and month is still missing | 🔒 **Manage** — search, correct and export stored records |

<sub>🔒 marks a screen that requires sign-in. Staff names are redacted.</sub>

---

## No build step

This is the part most visitors come for, so it goes first.

```
index.html + css/app.css + 13 js files
```

No framework, no bundler, no `npm install`, no transpiler, no CI build. Edit a file,
refresh the browser, see the change. Deploy by copying the folder to any web server
or turning on GitHub Pages. The backend is [Supabase](https://supabase.com) — the free
tier is comfortably enough.

This was a deliberate constraint, not a limitation we settled for. The people who
inherit this tool are facilities and environment staff at government agencies, not
front-end engineers. **A tool they cannot open and edit in five years is a tool they
will abandon.** Every dependency we did not add is one they will never have to resurrect.

What it costs: no type checking, no tree shaking, and the thirteen JS files share one
top-level scope, so load order in `index.html` is load-bearing. We think that is a
fair trade for a dashboard of this size, and the test suite catches the rest.

---

## The problem

### Public organizations are given an annual carbon reduction quota

South Korea has run a **Public Sector GHG Target Management System** since 2011.
Ministries, local governments and public agencies each receive a yearly reduction
target measured against a historical baseline, and the Ministry of Climate, Energy
and Environment audits performance after the year closes. **785 organizations** were
covered in 2024.

The required reduction steepens over time:

| Year | 2025 | 2026 | 2027 | 2028 | 2029 | 2030 |
|---|---|---|---|---|---|---|
| Required reduction vs. baseline | 15.2% | 17.4% | 20.1% | 23.7% | 28.1% | **37.4%** |

That last step is 9.3 percentage points in a single year. Replacing building plant
takes budget cycles, not weeks — so knowing early is the only lever that exists.

If you are outside Korea: the specific percentages differ, but the shape is the same
one you will recognize from CSRD, SECR, or any Scope 1/2 inventory obligation.

### The numbers are scattered

Emissions cannot be measured directly. You multiply **consumption × emission factor**.
And the consumption data lives in different places: electricity on the utility bill,
city gas and district heating on separate bills, vehicle fuel in refuelling records,
waste in bag-purchase logs. Three buildings means three sets of everything.

Most organizations keep this in a pile of spreadsheets. So when a factor is revised,
every historical file has to be found and recomputed; nobody can say who changed which
figure when; and after a few rounds of email, nobody is sure which file is current.

### You find out a year too late

It is a bathroom scale you are allowed to step on once a year. You learn you missed
the target after the year it belonged to has ended.

**In 2024, 242 of 785 organizations (31%) missed their target.** One in three.

> **So we built a scale you step on every month.**
> Where are we now · where will we land in December at this rate · how far is that
> from the target — open it any time and the three answers are there.

---

## What it does

| Screen | Purpose |
|---|---|
| **Home** | Live calculation of the management-evaluation score (60 pts GHG + 40 pts energy), with the full formula expandable |
| **This year** | Current-year usage and emissions by category and site, against the same period last year |
| **History** | Query past performance filtered by year, site and category, including **electricity and GHG per m² of floor area** to compare sites or before/after an extension |
| **Targets & roadmap** | Progress against the 2050 decarbonization roadmap — GHG, RE100 and waste tracked separately |
| **Outlook** | Projects the remaining months to estimate the year-end landing point, and flags the shortfall if the target is at risk |
| **Entry** | Monthly figures, with bulk paste/upload for a whole month at once |
| **Manage** | Emission factors, targets, per-site applicability, change history, user approval |

Also: sign-up with admin approval and three roles (view / edit / admin), a full audit
trail of every change (who, when, from what to what), dark mode, mobile layout, and
keyboard accessibility.

### How the projection works

Months not yet entered are filled **differently per energy source**, and both methods
take temperature into account, so a cold winter is distinguishable from genuine waste.

- **Electricity** — computed directly from the weather:
  *monthly use = daily base load × days + heating weight × heating degree days + cooling weight × cooling degree days.*
  The weights are fitted on daily temperatures since 2015, with a separate base load for each year.
  This year's base load is taken from the months already entered, with the weather share removed
- **Gas, district heating, vehicle fuel, renewables** — the average of the same month over the last
  two years, adjusted for trend and weather, then **scaled by how far this year's entered months
  ran above or below the model** (capped at 0.7–1.3×). Gas has seasonal patterns beyond temperature
  (it peaks in summer, apparently for cooling), so the temperature model did worse there

**How accurate** — each year from 2019 to 2025 was hidden and re-predicted, then compared with the
actual year-end total (main campus, Scope 1+2, mean error):

| Months entered | Mar | Jun | Sep |
|---|---|---|---|
| Previous method | 4.2% | 3.2% | 1.4% |
| **Current** | **1.7%** | **1.4%** | **0.6%** |

Approaches that were tried and dropped, and why, are in [`docs/decisions/201-전력-예측을-기온-가중치-모델로.md`](docs/decisions/201-전력-예측을-기온-가중치-모델로.md) (Korean).

On every chart, **actuals are a solid line and projections are dashed.** Where fact
ends and estimate begins is never ambiguous.

### The what-if calculator

Add solar capacity, buy renewable energy, or cut consumption by a percentage —
**the 2030 and 2050 outlook recalculates on the spot.** Nothing is saved, so it is
safe to experiment.

![What-if — add solar, buy renewables or cut usage, and the outlook updates immediately](img/simulator.gif)

<sub>The point is to see what it would take to hit the target *before* committing a capital budget.</sub>

---

## Adapting it to your organization

Everything organization-specific lives in **one file, `js/config.js`.** Nothing else
should need editing, which is what makes pulling future updates painless.

| Key | What |
|---|---|
| `supabase` | Your project URL and anon key (Project Settings → API) |
| `org` | Organization name, short name, logo |
| `sites` | Sites — name, HQ flag, coordinates, short name, server room, non-applicable categories, waste factors |
| `targetSites` | Which targets (GHG / RE100 / waste) apply to which site |
| `ghgBase` | Baseline emissions per year, as notified by the regulator |
| `roadmap` | Your own reduction roadmap. Leave `[]` to enter it in the UI |
| `factors` | **Emission factors — these are organization-specific. Replace them.** See the caveat below |
| `solar` | On-site solar capacity. `[]` if none |
| `evaluation` | Evaluation weightings and base year |

Change `sites` and the site buttons, descriptions and target copy throughout the UI
follow automatically. There is nothing else to hand-edit.

`ghgBase`, `roadmap`, `factors` and `solar` are **defaults**. Once saved from the Manage
screen, the stored value wins. In production, edit on screen rather than in code.

> ### ⚠️ About the emission factors
>
> The factors shipped in `js/config.js` are **effective factors back-derived from this
> one organization's reported inventory.** They are correct for NIA and wrong for you.
> Substitute your own before trusting any number this produces. The dashboard is the
> reusable part; the coefficients are not.

---

## Install

No server required.

**1. Clone**

```bash
git clone https://github.com/gmltks4240/nia-env-dashboard.git
cd nia-env-dashboard
```

**2. Create a Supabase project**

Create a project at [supabase.com](https://supabase.com), then run these in the SQL
Editor, in order:

```
supabase/auth_roles.sql        sign-in and roles
supabase/phase2.sql            extra metrics, year close, change history
supabase/waste_multi_size.sql  waste bag sizes
supabase/who_changed.sql       (optional) show names instead of emails in history
```

**3. Edit `js/config.js`** — see the table above.

**4. Site colors** (only if you have four or more sites)

Add color tokens to `--chart-site-*` in `css/app.css` and reference the token name in
each site's `color`. Three or fewer: leave it alone.

**5. Serve**

```bash
python3 -m http.server 8000
```

Open `http://localhost:8000`. To deploy, copy the folder to a web server or enable
GitHub Pages.

---

## Development

```bash
pip install playwright==1.65.1 && playwright install chromium   # once; same version as CI
python3 tests/run_all.py                                        # 13 suites
python3 tools/bump_version.py                                   # required after any css/js edit
```

`bump_version.py` rewrites the `?v=` query strings in `index.html` to content hashes.
Skip it and your users keep running the cached old file. `test_design_system` fails if
you forget.

```
index.html       markup · SVG sprite
css/app.css      styles (design tokens)
js/config.js     your organization  ← the only file adopters edit
js/core.js       constants · calculation · Supabase · auth
js/ui.js         toasts, dialogs, shared parts
js/charts.js     Chart.js configuration
js/dashboard.js  this year · history
js/home.js       home · evaluation score
js/outlook.js    targets, roadmap, projection
js/input.js      data entry
js/manage.js     management · change history
js/trip-data.js  generated rail fare/distance reference (do not hand-edit)
js/trip-engine.js  Scope 3 business-travel calculation (pure functions)
js/trip-ui.js    Scope 3 screens
js/main.js       tab events · boot()  ← must load last
```

The thirteen JS files share one top-level scope and run in the order listed in
`index.html`. `main.js` must be last.

---

## Where the numbers come from

The app itself has a **"sources · where to check"** panel per category. In short:

- **GHG emission factors** — effective factors derived from NGMS (Korea's national
  GHG inventory system) filings. Organization-specific; see the caveat above
- **TOE conversion** — Enforcement Rule of the Energy Act, energy calorific conversion
  table (revised 2022-11-21)
- **Waste** — blended incineration/landfill factors from 2024 provincial waste
  statistics
- **Weather** — [Open-Meteo](https://open-meteo.com) historical observations
- Every factor is editable from the UI. A revision never requires a code change

---

## How this is built

Three students, in the open. **Leaving a record of the reasoning counts as much as the
code**, so:

- **Changes went through PRs during the semester.** Commit messages and PR
  bodies explain *why*, and say what was tried and abandoned
- **Hard-to-reverse decisions land in [`docs/decisions/`](docs/decisions/)** — the
  situation, the options considered, the reason, and what we accept by choosing it
- **Meetings in [`docs/activity/meetings/`](docs/activity/meetings/)**, and a development journal
  generated weekly during the semester in [`docs/activity/`](docs/activity/)
- **Thirteen test suites run on every push to `main`** — design tokens, keyboard accessibility,
  calculation correctness, CSV export, cache busting, and more

The decision records are in Korean, but they are the most honest part of this
repository if you read it.

See [`CONTRIBUTING.md`](.github/CONTRIBUTING.md) to work on it with us.

---

## Who this is for

Any organization under Korea's public-sector GHG target regime will find the structure
close to identical. More broadly: anyone maintaining a Scope 1/2 inventory across
several sites in spreadsheets, who wants the current-year answer before the year ends.

## Contributing

If you try this at another organization, **an issue describing where you got stuck is
the single most useful thing you can send.** Pulling the organization-specific parts
(factors, evaluation formulas, site structure) out into configuration is the most
important open problem in this repository.

## License

[MIT](LICENSE) — use it, change it, redistribute it.

The logo and mascot artwork in `img/` belong to NIA and are **not** covered by the MIT
license. Replace them before using this elsewhere.
