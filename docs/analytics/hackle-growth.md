# Hackle CTA 실험

Muse Lab(118110)의 현재 표시 플랜 **그로스 해킹**에서 A/B 실험 `5`, 기능 플래그 `4`, 원격 구성 `syak_naver_cta_label`을 소비자 웹에 연결했다. 요금제 변경과 CRM 발송은 없다.

- [실험 콘솔](https://dashboard.hackle.io/workspaces/118110/experiments/517927/detail): 2026-11-08 12:22 KST 시작, 전체 대상 기기 A/B 50:50.
- 분배는 `device Id`. 기존 `syak_cid`를 재사용하여 비회원도 참여한다. 로그인 ID로 분배를 전환하지 않는다. 웹·앱 저장소는 별개이므로 기기 수와 사람 수를 구별한다.
- 네이버 URL이 있는 상세 하단 버튼만 A=기존 문구, B=`네이버에서 확인하기`. URL·예약 수단 우선순위·슬롯 버튼은 기존 동작을 유지한다.
- 플래그 Off나 SDK 오류는 기존 문구로 동작한다. 기존 SDK 인스턴스를 재사용하고 60초마다 설정을 갱신한다. 이미 열린 CTA는 상세 재진입 시 갱신된다.
- 원격 문구는 공백 제외, 24자 이하만 허용한다. 실험 진행 중 문구를 바꾸면 별도 버전으로 평가한다.
- 성공 지표는 `reserve_click` + `reservation_method=naver` + `shop_type=partner`의 고유 기기 / 전체 실험 노출 기기. 일반샵·전체 전환율은 보조 지표다.
- `booking_cta_view`는 표시한 그룹과 샵을 기록하는 보조 이벤트이며 예약 완료를 의미하지 않는다. 네이버 이동 이후 행동은 확인할 수 없다.
- QA SDK 호출은 `syak-qa-device-20261108`, `internal_qa=true`로 구별한다. 표본이 쌓이기 전에 승자를 결정하지 않는다.

[성장 리포트](https://dashboard.hackle.io/workspaces/118110/reports/64215)에 전체·파트너샵·일반샵 퍼널을 저장했다. 기기 기준 `service_enter → shop_view → reserve_click`, 마지막 단계는 네이버만, 파트너/일반은 상세·클릭 모두 동일한 `shop_type`을 필터링한다. 전환 완료 1일, 최근 3일 조회이며 샵 ID 일치까지 강제한 퍼널은 아니다.

운영 배포: `dpl_HUqe9hy5TbZqbZq5p5KtsvR7gGFK` → `www.themuselab.kr`. TypeScript, analytics 테스트 8개, lint(오류 0), 웹·Toss 빌드를 통과했다. Toss 미니앱 배포는 별도 절차이며 이번 배포는 Vercel 웹이다.

앱 레포의 `docs/hackle-growth.md`에 전체 콘솔 링크와 운영 절차를 함께 기록한다.

## 지역 온보딩 실험 (2026-12-24 코드 준비, 콘솔 실험은 아직 없음)

**목적**: 첫 방문자에게 지역을 먼저 묻는 것이 사진 탐색을 늘리는지 확인한다.

- A(대조): 자동으로 열지 않는다. 헤더의 지역 버튼으로 직접 고른다.
- B(실험): 첫 홈 진입에 같은 바텀시트를 자동으로 연다. `그냥 볼게요`·배경·Esc·뒤로가기로 건너뛸 수 있다.

### 설정

1. 콘솔에서 A/B 테스트를 만든다. 식별자 `device Id`, 그룹 A/B 50:50. A가 대조군이다.
2. 실험의 숫자 키를 웹 `VITE_HACKLE_REGION_EXPERIMENT_KEY`, 앱 웹 빌드 `EXPO_PUBLIC_HACKLE_REGION_EXPERIMENT_KEY`에 넣고 각각 다시 빌드·배포한다. 기존 SDK 키도 필요하다.
3. 시/도 전체 선택은 백엔드의 시/도 확장이 있어야 결과가 나온다. **백엔드를 먼저 배포한다.**

키가 없거나 SDK 실패, 2.5초 초과, 실험 준비·종료 상태면 A와 같은 화면이며 시간 초과는 노출로 기록되지 않는다.

### 대상과 노출

`variationDetail` 호출이 노출 기록이다. 아래 조건을 호출 **직전에** 확인하며 A/B에 똑같이 적용한다.

- 저장된 지역이 없고 지역을 고르거나 건너뛴 적이 없는 기기의 홈 진입. `?gu=`·`?cat=`·`?photo=`·`?shop=`·`/shop/` 진입은 제외.
- 화면이 보이는 상태(백그라운드 탭은 보일 때 시작), localStorage 사용 가능.
- 자동 접속 제외: `isIndexingAgent`(검색·AI 봇), `navigator.webdriver`, HeadlessChrome·Lighthouse. 2026-12-31부터 데스크톱 리눅스(Android·ChromeOS 제외)도 자동 접속으로 본다. 같은 기준으로 일반 이벤트도 보내지 않으므로, 리눅스 PC를 쓰는 실제 방문자도 통계에서 빠지고 이 날짜 전후의 노출·방문 수는 바로 비교할 수 없다. 다른 UA로 위장한 자동 접속은 남을 수 있다.
- 스크롤·탭 여부로는 거르지 않는다. 배정 전에 조작을 시작한 기기도 A/B 모두 노출로 센다. B라도 그때는 시트를 띄우지 않고 다음 진입에 띄운다. **배정 기준(ITT)** 으로 비교하고, 시트를 본 기기만 골라 비교하지 않는다.

### 지표

| 구분 | 지표 (분모는 해당 그룹의 전체 노출 기기) |
|---|---|
| 주 지표 | `gallery_view` 중 `ui_version=v2`(사진 상세 열기) 기기 비율 |
| 보조 | `shop_view`, `reserve_click` 기기 비율 |
| 처치 확인 | `region_onboarding_view`(source=auto), `region_onboarding_select`(applied=true) |
| 가드레일 | `region_onboarding_skip`, D1 재방문 |

지역 선택률은 시트를 자동으로 여는 B가 당연히 높으므로 성공 지표로 쓰지 않는다. 웹 샵 상세의 `gallery_view`에는 `ui_version`이 없어 필터가 필요하다. 앱 v2의 `gallery_view`는 이번에 추가되어 이전 기간과 비교할 수 없다.

### 이벤트

| 이벤트 | 시점 | 속성 |
|---|---|---|
| `region_onboarding_view` | 시트가 열릴 때 1회 | source, variation |
| `region_onboarding_select` | 시/도 선택(applied=false), 지역 적용(applied=true) | sido, gu(적용 시, 시/도 전체는 `전체`), step, applied, source, variation |
| `region_onboarding_skip` | 고르지 않고 닫을 때 | step, method=`link`/`dismiss`, source, variation |

source는 `auto`/`button`, variation은 `A`/`B`/`none`(실험 밖). 배정값은 `syak.region.experiment.v1`에 저장해 이후 이벤트에 붙인다.

### 표본 주의

최근 14일 홈 `app_screen_view` 26,331기기 중 `scroll_depth` 294, `gallery_view` 86, `reserve_click` 9기기였다. 홈 진입 대부분은 자동 접속으로 추정되며 실제 사용 규모는 작다. 큰 차이가 아니면 몇 주로도 판정하기 어려울 수 있고 `reserve_click`은 방향만 참고한다. 시작 전에 필요한 표본과 기간을 정하고, 중간 결과로 조기 종료하지 않는다.

> 네이버 CTA 실험 5는 코드에서 호출하는 화면이 없어 사실상 끝났지만 콘솔은 아직 RUNNING이다. 콘솔에서 종료 처리가 필요하다.
