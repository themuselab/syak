// Meta 픽셀 sink — 지도 화면의 탐색 이벤트를 보낸다.
// 상세 조회·예약·앱스토어 클릭·로그인·가입은 모든 화면이 거치는 analytics-runtime에서 보내므로 여기서는 제외한다.
import type { AnalyticsSink } from "../ports/analytics-sink";
import type { AnalyticsEvent } from "../domain/event";
import { metaPixel } from "../../../shared/platform/analytics-runtime";

export class MetaPixelSink implements AnalyticsSink {
  send(e: AnalyticsEvent): void {
    switch (e.event) {
      case "detail_view":
      case "reserve_click":
      case "app_open_click":
      case "session_start": // PageView는 픽셀 로드 시 1회 보낸다
        break;
      case "filter_apply":
      case "region_select":
      case "collection_click": // 검색/탐색 의도
        metaPixel.emit("Search", { search_string: e.source ?? e.shopDistrict });
        break;
      default:
        // 나머지는 커스텀 이벤트로 (핀/카드 클릭·갤러리 등 — 최적화엔 안 쓰이나 관측용).
        metaPixel.emit(`syak_${e.event}`, { shop_id: e.shopId }, true);
    }
  }
}
