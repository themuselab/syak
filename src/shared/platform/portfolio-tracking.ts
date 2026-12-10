import { analyticsDelivery } from './analytics-runtime';
export const trackPortfolio = (name: string, properties: Record<string, string | number | boolean>) =>
  analyticsDelivery.send(name, { ...properties, platform: 'web' });
