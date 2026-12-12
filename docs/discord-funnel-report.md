# 디스코드 GA 사용자 퍼널 리포트

매일 08:10 KST 예약인 ga4-discord-report가 PNG 그래프와 기존 요약을 한 메시지로 보낸다. GitHub 예약 실행은 지연될 수 있다. 그래프/집계 JSON/SVG는 Actions artifact에 7일 보관한다.

- 사진 피드: 피드 방문 → 사진 선택 → 디자인 상세 → 샵 상세 → 네이버 이동.
- 비회원: 로그인 필요 → 로그인 시작 → 로그인 또는 가입 완료 → 디자인 상세.
- 지역 방문 → 샥 이동 클릭 → 샥 진입 → 샵 상세 → 네이버 이동
- 전체 샵 상세 → 네이버 이동

지역별 표는 어제까지 7일 동안 /nail/gangnam/ 같은 주소로 시작한 세션을 landingPage로 분류한다. 각 열은 해당 이벤트가 발생한 세션 수로 순서를 강제하지 않는다. 샥 진입은 service_enter, 예약 클릭은 모든 reserve_click이다. 자연 검색과 AI 답변은 GA 기본 채널 기준이며 AI가 인용했지만 클릭하지 않은 경우는 측정하지 않는다.

그래프는 GA Funnel API의 닫힌 사용자 퍼널이다. 중간에 다른 행동이 있어도 되며 각 인접 단계 간 최대 24시간, 선택 기간 안의 행동만 집계한다. 모든 퍼널은 소비자 호스트 3개만 포함하고 sessionSource=internal_qa는 제외한다. 사장님 사이트 지표는 기존 별도 필드에 유지한다. 사용자 흐름은 같은 shop_id 연속 행동을 보장하지 않으며, 네이버 이동은 실제 예약 완료가 아니다.

정기 집계는 KST 어제까지 최근 7일이며 새 계측 시작일 2026-12-10 이전으로 내려가지 않는다. workflow_dispatch의 report_end=today는 오늘 포함 잠정치로 명시한다. GA 처리 지연·기준값 적용에 주의한다. 빈 응답은 데이터 없음/처리 대기, 누락 단계는 미집계로 표시하고 나머지 단계는 유지한다. 오류·역전 값은 조회 실패로 표시하며 0명으로 바꾸지 않는다. 분모 0의 전환율은 대시로 표시한다.

기존 7/30일 요약도 오늘 미완료 날짜를 제외하도록 수정했다. 횟수 비율은 사용자 전환율로 부르지 않는다. app-discord-report는 DB의 가입·즐겨찾기·관심 동네·푸시 기기·파트너 및 매장 수를 표시한다.

외부 차트 서비스 없이 Actions에서 SVG → PNG 렌더링 후 Discord multipart attachment로 전송한다. 숫자·한국어 라벨만 담으며 검색 원문과 사용자 개인정보는 보내지 않는다. DRY_RUN=1이면 Discord에 보내지 않고 결과를 artifact에 남긴다. 퍼널 조회 실패가 있으면 dry run은 실패한다.

검증: `node --test scripts/ga4-funnel-report.test.mjs`. 운영 테스트: `gh workflow run ga4-discord.yml -f dry_run=1 -f report_end=today`.

참고: [GA Funnel API](https://developers.google.com/analytics/devguides/reporting/data/v1/rest/v1alpha/properties/runFunnelReport), [Discord webhook](https://docs.discord.com/developers/resources/webhook).
