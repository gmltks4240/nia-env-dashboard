# awesome 목록 등재 — 조사 결과와 제출문

조사일: 2026-12-08 · 보강: 2026-12-09(1·3순위 제출 준비, 자리 정정)
전제: [`홍보-실행안.md`](홍보-실행안.md) 의 1·2번(About·스크린샷)과 영문 README 가 끝난 뒤에 하는 일.

**왜 하나** — 긱뉴스는 올린 날 하루 반응이 전부다. awesome 목록은 한 번 올라가면
1년 내내 조금씩 들어온다. 영문 README 가 없을 때는 의미가 없었고, 이제 생겼다.

각 목록의 기여 규칙을 직접 읽고 확인한 것만 적는다. 추측한 것은 그렇다고 표시한다.

**형식은 raw 파일에서 확인했다.** 깃허브 웹에서 보이는 모양(`*` 셋째 칸 들여쓰기)은
렌더링된 결과이고, 실제 소스는 세 목록 모두 `- ` 불릿이다. 여기 적은 줄은
`raw.githubusercontent.com` 의 원문을 그대로 옮긴 것이다 — 웹 화면을 보고 베끼면 틀린다.

> 2026-12-09: 처음 올린 판에 이 함정이 그대로 들어가 있어, 실제로 `- *   [NIA...` 처럼
> 불릿이 겹친 줄을 만들었다. 웹 편집기가 줄 앞에 `- ` 를 자동으로 붙이기 때문이다.

---

## 결론 요약

| 목록 | 별 | 제출 | 판단 |
|---|---|---|---|
| [open-sustainable-technology](https://github.com/protontypes/open-sustainable-technology) | 2.6k | 가능 | **1순위.** 보류 조건 해결(2026-12-09) — 제출문 준비 끝 |
| [awesome-sustainable-finance](https://github.com/open-risk/awesome-sustainable-finance) | 87 | 가능 | **2순위.** 규칙이 명확하고 통과 가능성이 높다 |
| [awesome-decarbonization](https://github.com/co3org/awesome-decarbonization) | 7 | 가능 | 3순위. 목록 자체가 작아 유입은 거의 없다 |
| [awesome-selfhosted](https://github.com/awesome-selfhosted/awesome-selfhosted) | 344k | **하지 않는다** | 규칙상 자격 미달 + AI 작성 기여 금지 (아래) |

---

## 1. open-sustainable-technology (별 2.6k) — 1순위

가장 크고, 주제가 정확히 맞는다.

**들어갈 자리** — `## Emissions` 아래 `### Carbon Intensity and Accounting`

**형식** (기여 규칙에 적힌 그대로)

```
- [Project Name](Project URL) - A sentence that describes your project and what makes it different from others.
```

별·언어·라이선스 같은 부가 정보 없이 **링크 + 한 문장**이다. 손으로 쓴 목록이다.

### 어디에 넣나 — 알파벳 순이 아니다 (2026-12-09 정정)

처음에 "알파벳 순서로 끼워 넣기" 라고 적었는데 **틀렸다.** raw 원문을 받아 보니
그 섹션은 `NMF.earth app` → `EnergyPATHWAYS` → `blockchain-carbon-accounting` 순서다.
알파벳도, 별 개수도 아니다 — **새 항목을 뒤에 붙여 온 목록**이다.
기여 규칙에도 순서 얘기가 없다("Add your project in the following format" 뿐).

그래서 **섹션 맨 끝, `emit-ghg` 줄 바로 다음**에 한 줄 추가한다.
2026-12-09 기준 그 줄은 README 1215번째 줄이고, 1218번째 줄이 다음 소제목
(`### Carbon Offsets and Trading`)이다. 그 사이 빈 줄 둘은 건드리지 않는다.

```
- [emit-ghg](https://github.com/emit-sds/emit-ghg) - Mapping of greenhouse gases with EMIT.
- [NIA Environmental Management Dashboard](https://github.com/gmltks4240/nia-env-dashboard) - Monthly greenhouse gas and energy inventory for public sector organizations under Korea's public-sector GHG target management scheme, projecting the year-end outcome against reduction targets while the year is still open, with no build step so that non-developer staff can maintain it.
```

위 줄은 자리를 알려주기 위한 **기존 줄**이다. 추가하는 것은 아래 한 줄뿐이다.

### ✅ 보류 조건은 해결됐다 (2026-12-09)

규칙의 조건은 이렇다.

> The projects must be actively used or in active development at the time of listing.
> You need to show that others beyond the project's main developers are using the project.
> Good indicators include issues or pull requests from external users.

**사용자 확인: NIA 환경경영 담당자가 실제 업무에 쓰고 있다**(2026-12-09 확인).
`README.md`·`README.en.md` 에도 그렇게 적혀 있다. 앞 문장(actively used)은 충족한다.

다만 뒤 문장의 **"좋은 지표" 로 규칙이 꼽는 것은 외부 사용자의 이슈·PR** 이고,
이 저장소에 올라온 PR 은 전부 팀원 것이다(별 3 · 포크 0). 즉 **실사용은 사실이지만
깃허브에서 눈으로 확인되지는 않는다.** 심사자가 지표만 보면 모자라 보일 수 있다.

**그래서 PR 본문에 그 사정을 먼저 적는다.** 숨기고 통과하기를 노리는 쪽보다
적어 두고 `Under Observation` 을 감수하는 쪽이 낫다 — 규칙에 보류 처리가
명시돼 있고, 보류는 거절이 아니다. 거짓으로 쓰지 않는다는 원칙 그대로다.

> AI 작성 기여 금지 조항은 **없다**(awesome-selfhosted 와 다른 점). 기여 규칙
> 전문을 받아 확인했다. 그래서 이 목록은 제출문을 적어 둬도 규칙 위반이 아니다.

### PR 제목

```
Add NIA Environmental Management Dashboard to Carbon Intensity and Accounting
```

### PR 본문

```
Adds a greenhouse gas and energy inventory dashboard for public sector organizations.

**What it is** — Monthly utility figures (electricity, gas, district heating, vehicle
fuel, waste) are converted to tCO2eq and scored against the reduction targets assigned
under Korea's public-sector GHG target management scheme, which covers 785 organizations
as of 2024. The remaining months of the year are projected from trend, so a shortfall
surfaces mid-year instead of at year end.

**What makes it different from the other entries in this section** — most carbon
accounting tools here report what has already happened. This one is built around the
in-year decision: it estimates where the year will land and flags the gap while the
organization can still act on it. It also has no build step — plain static files plus a
hosted Postgres — because the people who maintain it are environmental staff, not
developers.

**Against the listing criteria**

- Actively used: in operational use at the National Information Society Agency (NIA),
  South Korea, for its own target-management reporting.
- Active development: commits most weeks; weekly logs are in `docs/activity/`.
- Reusable and documented: sites, targets and emission factors live in a single
  `js/config.js`, and emission factors are editable in the UI without touching code.
  README in Korean and English.
- Open source: MIT.
- Live demo: https://gmltks4240.github.io/nia-env-dashboard/

One thing I should be upfront about regarding "users beyond the project's main
developers": the operational user is the organization the tool was built for, and we do
not yet have issues or pull requests from unaffiliated users. If that falls short of the
bar, please label this Under Observation rather than closing it — we would rather be
reviewed later than overstate where the project is.
```

### 방법

1. 저장소를 fork
2. `README.md` 의 `emit-ghg` 줄 **다음**에 위 한 줄 추가
3. 깃허브 웹 편집기를 쓰면 **줄 앞에 `- ` 가 자동으로 붙는지 확인한다** —
   2순위에서 `- *   [NIA...` 가 나온 원인이다. 붙었으면 지운다
4. PR 생성 (제목·본문 위 그대로)

## 2. awesome-sustainable-finance (별 87) — 2순위

규칙이 짧고 명확하다. 통과 가능성이 가장 높다.

**들어갈 자리** — `# Open Source Frameworks` 아래 `Other Carbon Footprint`

**형식**

```
[Brief Name](repository link) - Brief Description (tagline)
```

같은 섹션의 실제 항목

```
- [CityCatalyst](https://github.com/Open-Earth-Foundation/CityCatalyst) - Open Source carbon accounting for cities.
```

**제출할 줄**

```
- [NIA Env Dashboard](https://github.com/gmltks4240/nia-env-dashboard) - Open source greenhouse gas and energy accounting for public sector organizations (Scope 1/2 inventory with year-end target projection).
```

**규칙 요약**

- 오픈소스 코드나 공개 데이터여야 한다 (웹사이트·논문 링크는 대상 아님) — 해당함
- **제안 하나당 PR 하나**
- 저장소 링크는 `https://` 를 포함한 전체 주소
- PR 제목과 커밋 메시지를 구체적으로
- 별 개수·프로젝트 나이 조건 **없음**

---

## 3. awesome-decarbonization (별 7) — 3순위

규칙이랄 게 없다. README 에 "Contributions are very welcome!" 한 줄뿐이고
`CONTRIBUTING.md` 는 아예 없다(404 확인). **목록 자체가 작아서(별 7개) 들어와도
유입은 거의 없다.** 10분이면 되니 1번을 하는 김에 같이 하는 정도.

**들어갈 자리** — `## Visualization & Dashboard Tools`. 항목이 다섯 개뿐이고
여기도 알파벳 순이 아니다. **`Grafana + InfluxDB` 줄 다음, 섹션 맨 끝**에 붙인다.
2026-12-09 기준 README 107번째 줄이고, 109번째 줄이 `## Reports & Analyses` 다.

**형식** — 불릿은 `- `, 설명 앞은 **en 대시(–)** 다. 하이픈(-)이 아니다.
이 목록만 다르다. 1·2순위는 하이픈이다.

```
- [Grafana + InfluxDB](https://github.com/grafana/grafana) – Industry-standard time-series visualization.
- [NIA Env Dashboard](https://github.com/gmltks4240/nia-env-dashboard) – Monthly greenhouse gas and energy inventory dashboard for public sector organizations, with year-end projection against reduction targets.
```

위 첫 줄은 자리를 알려주는 **기존 줄**이고, 추가하는 것은 아래 한 줄이다.

**PR 제목**

```
Add NIA Env Dashboard to Visualization & Dashboard Tools
```

**PR 본문** — 규칙이 없으니 길게 쓸 필요가 없다.

```
Monthly greenhouse gas and energy inventory dashboard for public sector organizations
in South Korea, used in operation at the National Information Society Agency (NIA).
It projects the year-end outcome against the organization's reduction target while the
year is still open. Static files, no build step. MIT.

Demo: https://gmltks4240.github.io/nia-env-dashboard/
```

## 4. awesome-selfhosted (별 344k) — 올리지 않는다

가장 크고 탐나는 목록이지만, **규칙을 읽어 보니 두 가지 이유로 해당하지 않는다.**

### (1) AI 가 쓴 기여를 금지한다

기여 규칙에 이렇게 적혀 있다.

> Machine/LLM-generated contributions are not allowed and will result in a ban.

게다가 규칙 문서 안에 AI 에이전트를 향한 주석이 따로 들어 있다 — PR·이슈를 올리지
말 것, **사람이 제출하도록 항목 문구를 대신 써 주지도 말 것.** 그래서 이 문서에는
awesome-selfhosted 용 제출문을 **의도적으로 적지 않았다.** 규칙을 우회하는 셈이 된다.

직접 쓰셔서 직접 올리는 것은 당연히 됩니다. 다만 아래 (2)를 먼저 보세요.

### (2) 자격 조건에 걸린다

| 조건 | 이 프로젝트 |
|---|---|
| 첫 릴리스 후 **4개월** 경과 | 태그된 릴리스가 **없음** → 현재 미달 |
| 특정 클라우드 제공자에 의존하면 제외 | Supabase 에 의존 → 최소한 `⚠` (외부 독점 서비스 의존) 표시 대상 |
| 데이터는 별도 저장소의 YAML 로 제출 | `awesome-selfhosted-data` 의 `software/이름.yml` |

목록 규칙이 "자기 서버에 올릴 수 있는 것"을 전제로 하는데, 이 프로젝트는 데이터를
Supabase(호스팅 서비스)에 둔다. Supabase 자체는 셀프호스팅이 가능하지만 이 저장소의
설치 안내는 supabase.com 가입을 전제로 한다.

**나중에 자격을 갖추려면** — 릴리스 태그를 달고(4개월 대기), 셀프호스팅 Supabase
설치 안내를 추가하면 다시 검토할 수 있다. 지금 할 일은 아니다.

---

## 기대 효과 — 솔직하게

| | |
|---|---|
| 1·2·3번 모두 등재 성공 | 2주 유입 수십 명, 별 5~15개 추가 |
| 1번만 성공 | 유입 대부분이 여기서 온다. 목록 크기 차이가 그만큼 크다 |
| 전부 거절 | 가능성 있다. 특히 1번은 위 조건 때문에 보류될 수 있다 |

awesome 목록의 가치는 **터지는 것이 아니라 꾸준한 것**이다. 긱뉴스가 하루 100명이면
awesome 은 한 달에 열 명씩 1년이다. 둘 다 해야 의미가 있다.

**거절당해도 기록이 남는다.** PR 주소와 받은 피드백은 그 자체로 "외부 커뮤니티에
내보고 반응을 받았다"는 증거다. 통과 여부보다 시도한 기록이 남는 쪽이 중요하다.

---

## 하는 순서

1. ~~1번의 ⚠️ 조건을 먼저 판단한다~~ → **2026-12-09 해결.** NIA 실사용 확인
2. ~~2번 PR~~ → **2026-12-09 제출** (아래 기록)
3. **1번 PR** ← 다음 할 일. 제출문·자리·PR 본문 모두 위에 준비돼 있다
4. 여유 있으면 3번 (1번과 같이 하면 10분)
5. 올린 PR 주소를 아래에 기록한다

## 올린 PR 기록

| 날짜 | 목록 | PR | 상태 |
|---|---|---|---|
| 2026-12-09 | awesome-sustainable-finance | [open-risk/awesome-sustainable-finance#36](https://github.com/open-risk/awesome-sustainable-finance/pull/36) | 열림 — 관리자 검토 대기 |

결과가 나오면(병합·거절·수정 요청) 여기에 적는다. **거절당해도 지운다기보다
받은 피드백을 적어 둔다** — 외부 커뮤니티에 내보고 반응을 받았다는 기록 자체가
남는 것이 목적이기 때문이다.
