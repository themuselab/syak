import { analyticsDelivery } from './analytics-runtime';
export const trackPortfolio = (name: string, properties: Record<string, string | number | boolean>) =>
  analyticsDelivery.send(name, { ...properties, platform: 'web' });
/** 지역 온보딩 실험 키. 비어 있으면 실험 없이 A(자율 선택)로 동작한다. docs/analytics/hackle-growth.md */
export const regionExperimentKey = Number(import.meta.env.VITE_HACKLE_REGION_EXPERIMENT_KEY) || undefined;
export const decideRegionOnboarding = analyticsDelivery.decideRegionOnboarding;
