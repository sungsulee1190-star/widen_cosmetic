# 주간 데이터 업데이트 절차

대시보드의 "이번 주" 데이터(트렌드, 업로드 계획, 할 일, 시즌)를 **매주 월요일** 갱신하는 절차입니다.
Orca가 매주 월요일 08:47(한국시간)에 로컬 프로젝트에서 실행합니다. 공개 자료 확인과 테스트를 마친 주간 데이터만 GitHub main에 반영합니다.

> 원칙: **출처 없는 숫자·순위는 쓰지 않는다.** 확인 못 한 것은 수치 없이 쓰거나 비워 둔다.

## 0. 준비

최신 origin/main에서 임시 작업 폴더를 만들어 진행합니다. 다른 작업과 충돌하면 덮어쓰지 말고 Orca 실행 기록에 사유를 남깁니다.

## 1. 롤오버 (기계 작업)

```bash
npm run weekly
python3 scripts/qoo10-observe.py
python3 scripts/market-replay.py --freeze "$(date -v-1d +%F)"  # macOS, 월요일만
```

- 지난주 트렌드·업로드·할 일을 `data/history/<지난주>/` 에 보관
- 지난주 트렌드·업로드에 나온 SKU 의 `weeklyHistory` 에 한 줄 추가 → '주차' 필터가 실제 기록으로 동작
- `data/meta.json` 을 이번 주로, `researchPending: true`
- 이미 이번 주면 아무것도 안 함 (두 번 돌려도 안전)

수집 실패 시 `data/market/observations/`에 남은 오류를 확인합니다. `npm run market`으로 결측 상태를 반영하고 실행 기록에 실패를 남깁니다. 지난주 월요일부터 일요일까지의 공개 근거만 `data/market/week-signals.json`의 직전 일요일 키에 넣습니다. 월요일 관측을 지난주 자료로 쓰지 않습니다.

## 2. 리서치 → 데이터 갱신

| 파일 | 할 일 | 규칙 |
|---|---|---|
| `data/weekly-trends.json` | 이번 주 일본 판매 기준 트렌드 K-뷰티 SKU **3개**로 교체 | 각 항목에 `sources` (제목·URL·날짜) **2개 이상**. `whyTrending` 의 숫자·순위는 출처에 있는 것만. `imageUrl` 은 `""` 또는 `images/...` (외부 핫링크 금지). `links.qoo10` 은 Qoo10 JP 검색 URL |
| `data/sku-list.json` | 새 트렌드 제품이 없으면 추가. 기존 제품이면 `weeklyHistory` 에 이번 주 `{"week","signal":"트렌드","summary"}` | 가격·마진·경쟁 수는 확인한 것만. 모르면 필드를 빼 둠(화면엔 '—') |
| `data/weekly-uploads.json` | 이번 주 월~일 업로드 계획 7개 | `skuId` 는 `sku-list.json` 에 있는 id. 트렌드 SKU 우선 |
| `data/actions.json` | 이번 주 할 일 5~7개 | **새 id** (`act-2026w47-01` …). 같은 id 를 재사용하면 지난주 체크 상태가 따라옴 |
| `data/season-calendar.json` | 월이 바뀌었거나 세일 일정(Qoo10 메가와리 등)이 새로 발표됐으면 갱신 | 수요 판단이 추정이면 `currentMonth.basis` 에 근거를 적음. `metric` 은 출처 수치가 없으면 "상승"/"꾸준" |
| `data/meta.json` | `researchPending: false`, `sources` 에 이번 주 사용한 출처 전부, `updatedBy` | |

추천 출처: Qoo10 JP 랭킹·공식 공지, Qoo10 월간 코스메 랭킹 보도자료(value-press), 올리브영 랭킹, @cosme, WWD Japan, 일본 뷰티 매체. 로그인이 필요한 페이지는 쓰지 않음.

## 3. 확인

```bash
npm test
python3 -m http.server 8000   # http://localhost:8000 에서 첫 화면 확인
```

`npm test` 가 잡는 것: JSON 구조, 주차 형식, `researchPending: false` 인데 출처 없는 트렌드, 로컬 이미지 파일 누락, id 중복.

## 4. 저장소 반영

수집 성공, 이번 주 기준일과 출처, 리서치 완료, 테스트 통과를 모두 확인합니다. 이번 실행에서 갱신한 공개용 데이터 JSON만 골라 비밀값과 개인정보가 없는지 확인한 뒤 커밋하고 `git push origin HEAD:main`으로 반영합니다. 강제 푸시는 하지 않습니다. 실패하면 반영을 중단하고 `~/Library/Logs/widen-weekly.log`에 시각과 실패 단계를 기록합니다.

## 화면에서 보이는 것

- 첫 화면 제목 아래: `📅 데이터 기준 2026-W47 · 11/16 업데이트 · 출처 8건`
- 이번 주보다 오래되면: `⚠️ 이번 주보다 N주 지났습니다`
- 롤오버만 하고 리서치 전이면: `⏳ 리서치가 아직 반영되지 않았습니다`
- 사이드바 하단: `데이터 2026-W47`
