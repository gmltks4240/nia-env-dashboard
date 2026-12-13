# awesome 목록 등재 — 조사 결과와 제출문

조사일: 2026-12-08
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
| [open-sustainable-technology](https://github.com/protontypes/open-sustainable-technology) | 2.6k | 가능 | **1순위 — 제출함** (2026-12-09, PR #1701 검토 대기) |
| [awesome-sustainable-finance](https://github.com/open-risk/awesome-sustainable-finance) | 87 | 가능 | **2순위 — 등재 완료** (2026-12-09 병합) |
| [awesome-decarbonization](https://github.com/co3org/awesome-decarbonization) | 7 | 가능 | **3순위 — 제출함** (2026-12-09, PR #7 검토 대기) |
| [awesome-selfhosted](https://github.com/awesome-selfhosted/awesome-selfhosted) | 344k | **하지 않는다** | 규칙상 자격 미달 + AI 작성 기여 금지 (아래) |

---

## 1. open-sustainable-technology (별 2.6k) — 1순위

가장 크고, 주제가 정확히 맞는다.

**들어갈 자리** — `## Emissions` 아래 `### Carbon Intensity and Accounting`

**형식** (그 섹션의 실제 항목을 그대로 옮긴 것)

```
- [NMF.earth app](https://github.com/NMF-earth/nmf-app) - iOS & Android app to understand and reduce your carbon footprint.
```

별·언어·라이선스 같은 부가 정보 없이 **링크 + 한 문장**이다. 손으로 쓴 목록이다.

**제출할 줄**

```
- [NIA Environmental Management Dashboard](https://github.com/gmltks4240/nia-env-dashboard) - Greenhouse gas and energy inventory dashboard for public sector organizations, projecting the year-end landing point against reduction targets while the year is still open. Static files, no build step.
```

**넣을 자리** — 그 섹션 **맨 끝**, `emit-ghg` 줄 다음.

2026-12-09 에 upstream `README.md` 원문을 받아 확인했다. 그 섹션은 항목이 39개이고
**알파벳 순이 아니다** — 첫 줄부터 NMF.earth · EnergyPATHWAYS · blockchain-carbon-accounting
순이고 마지막이 emit-ghg 다. 뒤에 붙여 온 목록이라 새 항목도 뒤에 붙인다.
(이 문서에 한때 '알파벳 순서로 끼워 넣기' 라고 적혀 있었다. 틀린 것이라 고쳤다.)

**방법** — 저장소 fork → `README.md` 해당 섹션 맨 끝에 한 줄 추가 → PR

깃허브 웹 편집기는 줄 앞에 `- ` 를 자동으로 붙인다. 2순위에서 `- *   [NIA…` 가
나온 원인이 그것이다. 붙었으면 지운다.

### PR 제목

```
Add NIA Environmental Management Dashboard
```

### PR 본문

기여 규칙의 '외부 사용자' 조건을 숨기지 않고 먼저 적는다. 보류는 거절이 아니고,
숨기고 통과를 노리면 나중에 신뢰를 잃는다.

```
### What this project is

A dashboard for the greenhouse gas and energy inventory that public sector
organizations in South Korea report every year under the national public-sector
GHG target management scheme (785 organizations as of 2024). Monthly electricity,
gas, district heating, vehicle fuel and waste figures go in; emissions, the
statutory performance-evaluation score, and a year-end projection against the
reduction target come out while the year is still open.

### Against your criteria

- **Actively used / in active development** — in production at the public
  institution it was built for (Korea's NIA), and under active development.
- **Use beyond the main developers** — the institution's environmental management
  staff use it; they are not part of the development team. But there are no
  external issues or pull requests yet, which is the public indicator your
  guideline names. We would rather flag this than overstate it, so an
  "Under Observation" label is expected and fine.
- **Reusable and documented** — site-specific values (sites, emission factors,
  baselines, targets) are isolated in a single config file. README in Korean
  and English, with setup steps.
- **Open source license** — MIT.
- Git link used, as requested.

The entry is added at the end of `### Carbon Intensity and Accounting`,
following the section's existing order rather than alphabetically.
```

### ✅ 자격 조건 — 해결하고 올렸다 (2026-12-09)

기여 규칙에 이런 조건이 있다.

> You need to show that others beyond the project's main developers are using the project.
> Good indicators include issues or pull requests from external users.
> (만든 사람들 말고 다른 사람이 쓰고 있다는 것을 보여야 한다.
> 외부 사용자의 이슈·PR 이 좋은 지표다)

**앞 문장은 충족한다** — NIA 환경경영 담당자가 실제 업무에 쓰고 있음을 소유자가
확인했다(2026-12-09). `README.md`·`README.en.md` 에도 그렇게 적혀 있다.

**뒤 문장은 못 맞춘다** — 규칙이 지표로 꼽는 외부 사용자의 이슈·PR 이 없다.
별 3 · 포크 0 이고 올라온 PR 은 전부 팀원 것이다. 실사용은 사실이지만
깃허브에서 눈으로 확인되지는 않는다.

**그래서 숨기지 않고 PR 본문 마지막에 그 사정을 먼저 적었다** (위 'PR 본문' 참고).
`Under Observation` 라벨로 보류될 수 있고, 그것은 거절이 아니다 — 규칙에 보류
처리가 명시돼 있다. 과장해서 통과하기를 노리는 쪽보다 적어 두고 보류를 감수하는
쪽을 골랐다.

---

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

규칙이랄 게 없다. README 에 "Contributions are very welcome!" 한 줄뿐이다.
**다만 목록 자체가 작아서(별 7개) 들어와도 유입은 거의 없다.** 10분이면 되니
1·2번을 하는 김에 같이 하는 정도.

**들어갈 자리** — `## Visualization & Dashboard Tools` 섹션 **맨 끝**,
`Grafana + InfluxDB` 줄 다음. 그 아래 빈 줄과 `## Reports & Analyses` 는 건드리지 않는다.

2026-12-09 에 원문을 받아 확인했다. 그 섹션은 항목이 5개뿐이고 알파벳 순이 아니다
(Electricity Maps · Carbon Interface · Energy Dashboard · OpenEnergy · Grafana).
설명 앞 문자는 **U+2013 en 대시(–)** 임을 바이트로 확인했다. 하이픈이 아니다.

**기여 규칙** — README 의 `## Contributing` 에 "Contributions are very welcome!"
한 줄이 전부다. 형식·자격 조건이 없다. 다만 **목록 전체가 CC0(퍼블릭 도메인)** 이라
여기 보탠 한 줄은 퍼블릭 도메인으로 들어간다. 우리 저장소의 MIT 라이선스와는 별개다.

**형식** — 불릿은 `- `, 설명 앞은 **en 대시(–)** 다. 하이픈(-)이 아니다.

```
- [OSeMOSYS](https://github.com/OSeMOSYS/OSeMOSYS) – Open Source Energy Modelling System for long-term energy planning.
```

**제출할 줄**

```
- [NIA Env Dashboard](https://github.com/gmltks4240/nia-env-dashboard) – Monthly greenhouse gas and energy inventory dashboard for public sector organizations, with year-end projection against reduction targets.
```

### 커밋 메시지 (웹 편집기)

```
Add NIA Env Dashboard to Visualization & Dashboard Tools
```

### PR 제목

```
Add NIA Env Dashboard
```

### PR 본문

```
A dashboard for the greenhouse gas and energy inventory that public sector
organizations in South Korea report every year. Monthly electricity, gas,
district heating, vehicle fuel and waste figures go in; emissions and a
year-end projection against the reduction target come out while the year
is still open.

- In production at the public institution it was built for, and under
  active development
- Static files, no build step — deploys to GitHub Pages or any web server
- MIT licensed, Korean and English README

Added at the end of `Visualization & Dashboard Tools`, using the en dash
the section already uses.
```

---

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

## 하는 순서 — 2026-12-09 로 끝났다

1. ~~1번의 ⚠️ 조건을 먼저 판단한다~~ → NIA 실사용 확인 (소유자)
2. ~~1번 PR~~ → 제출 (PR #1701)
3. ~~2번 PR~~ → 제출 후 **병합됨** (PR #36)
4. ~~3번 PR~~ → 제출 (PR #7)
5. 올린 PR 주소를 아래에 기록한다 → 기록함

남은 것은 **결과를 받아 아래 표에 적는 일**뿐이다.

## 올린 PR 기록

| 날짜 | 목록 | PR | 상태 |
|---|---|---|---|
| 2026-12-09 | awesome-sustainable-finance | [open-risk/awesome-sustainable-finance#36](https://github.com/open-risk/awesome-sustainable-finance/pull/36) | **병합됨** (2026-12-09 확인) |
| 2026-12-09 | open-sustainable-technology | [protontypes/open-sustainable-technology#1701](https://github.com/protontypes/open-sustainable-technology/pull/1701) | 열림 — 검토 대기 |
| 2026-12-09 | awesome-decarbonization | [co3org/awesome-decarbonization#7](https://github.com/co3org/awesome-decarbonization/pull/7) | 열림 — 검토 대기 |

세 곳 모두 제출했다. 넣은 자리는 각각 원문과 대조해 확인했다 — 1순위는 항목이
39→40, 3순위는 5→6 이 됐고 기존 항목은 하나도 건드려지지 않았다.
3순위는 en 대시(U+2013)로 들어간 것까지 확인했다.

2순위는 통과했다. 리뷰 코멘트도 수정 요청도 없이 그대로 merge 됐다 —
제출문 형식을 raw 원문에서 확인해 맞춘 것이 통했다고 본다.
1순위·3순위는 제출만 된 상태이고 검토 결과를 기다린다.

결과가 나오면(병합·거절·수정 요청) 여기에 적는다. **거절당해도 지운다기보다
받은 피드백을 적어 둔다** — 외부 커뮤니티에 내보고 반응을 받았다는 기록 자체가
남는 것이 목적이기 때문이다.
