import { createAnalyticsDelivery, isAutomatedVisit } from './analytics-delivery';
import { clientId } from './visitor';
import { createClarityTracking } from './behavior-tracking';
import { createMetaPixel } from './meta-pixel';

/** VITE_META_PIXEL_ID가 있을 때만 동작한다(Vercel 환경변수). */
export const metaPixel = createMetaPixel(import.meta.env.VITE_META_PIXEL_ID, isAutomatedVisit);
metaPixel.start();
const clarity = createClarityTracking(import.meta.env.VITE_CLARITY_PROJECT_ID ?? 'zd1l2cqi0i');

export const analyticsDelivery = createAnalyticsDelivery({
  sdkKey: import.meta.env.VITE_HACKLE_SDK_KEY,
  gtmId: import.meta.env.VITE_GTM_ID,
  transport: import.meta.env.VITE_ANALYTICS_TRANSPORT,
  deviceId: clientId,
  onEvent: (name, params) => { metaPixel.onEvent(name, params); clarity(name, params); },
});
