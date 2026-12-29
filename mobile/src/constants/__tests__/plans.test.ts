import { APP_CONFIG, SUBSCRIPTION_PLANS } from '../index';

describe('subscription plan constants', () => {
  it('exposes free, weekly, and monthly plans without hardcoded store prices', () => {
    expect(SUBSCRIPTION_PLANS.free.tryOnLimit).toBe(3);
    expect(SUBSCRIPTION_PLANS.weekly.period).toBe('weekly');
    expect(SUBSCRIPTION_PLANS.monthly.period).toBe('monthly');
    expect(SUBSCRIPTION_PLANS.weekly).not.toHaveProperty('price');
    expect(SUBSCRIPTION_PLANS.monthly).not.toHaveProperty('price');
  });

  it('does not publish unverified ratings or user counts', () => {
    expect(APP_CONFIG).not.toHaveProperty('socialProof');
  });
});
