import { config } from '../environment';

describe('mobile environment config', () => {
  it('falls back to a local API base URL in tests', () => {
    expect(config.api.baseUrl).toMatch(/^https?:\/\//);
    expect(config.api.timeout).toBeGreaterThan(0);
  });

  it('uses the StyleTryOn app name by default', () => {
    expect(config.app.name).toBe('StyleTryOn');
  });
});
