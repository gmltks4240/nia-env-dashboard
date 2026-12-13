# 출장(철도) Scope 3 도구

출장 기록에서 **기차 이동의 탄소 배출량**을 산정하는 도구 모음이다.
화면에서 돌지 않는다 — 필요할 때 사람이 직접 실행한다.

## 무엇이 있나

| 파일 | 하는 일 |
|---|---|
| `trip.py` | 재산정·검증·표본. 세 기능이 한 파일에 있다 — `docs/decisions/051-출장-분석도구-통합.md` |
| `build_trip_ref.py` | 운임·거리 기준표 엑셀 → `js/trip-data.js` 의 `@trip-ref` 블록 |
| `build_trip_fares.py` | 코레일 KTX 운임표 → `@trip-fare` 블록 |
| `build_trip_lines.py` | 철도운행거리 엑셀 → `@trip-lines` 블록 (KTX 아닌 일반선) |
| `build_trip_seen.py` | 관내출장 엑셀 → `@trip-seen` 블록 (반복 확인된 파생 금액) |
| `build_trip_routes.py` | 승차권으로 확인한 경로 CSV → `@trip-routes` 블록 |

`build_*` 가 쓰는 대상 파일은 모두 `js/trip-data.js` 다. 그 파일은 **사람이 직접 고치지 않는다** —
도구가 블록을 통째로 덮어쓴다(`@trip-labels` 블록만 예외로 손으로 넣는다).

```bash
python3 tools/scope3-trip/trip.py eval   <관내출장.xls>    # 재산정 · 등급 집계
python3 tools/scope3-trip/trip.py verify <관내출장.xls>    # A 등급 검증 3종
python3 tools/scope3-trip/trip.py sample <관내출장.xls> --out 표본.csv
```

> ⚠️ 출력 CSV 에는 **원본 장소명과 파일첨부 ID** 가 들어간다. 공개 저장소이므로 커밋하지 않는다.

## 옛 경로로 적힌 문서를 볼 때

2026-12-13 까지 이 도구들은 `tools/` 바로 아래에 있었다. 그래서 그 이전에 쓴
`docs/decisions/` 와 `docs/superpowers/` 의 글에는 `tools/trip.py` ·
`tools/build_trip_seen.py` 처럼 적혀 있다. **그때의 기록이라 고치지 않았다** —
읽을 때 `tools/scope3-trip/` 아래로 바꿔 읽으면 된다.

지금 쓰는 문서(`CLAUDE.md` · `docs/HANDOFF-trip-scope3.md` · 코드 주석)는 새 경로로 갱신했다.

## 더 읽을 것

출장 작업을 시작한다면 **`docs/HANDOFF-trip-scope3.md` 부터** 읽는다.
