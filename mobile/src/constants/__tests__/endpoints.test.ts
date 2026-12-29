import { API_ENDPOINTS, APP_CONFIG } from '../index';

describe('app constants', () => {
  it('keeps try-on and wardrobe endpoints under versioned paths', () => {
    expect(API_ENDPOINTS.tryOn.process).toBe('/try-on/process');
    expect(API_ENDPOINTS.wardrobe.items).toBe('/wardrobe/items');
    expect(API_ENDPOINTS.auth.login).toBe('/auth/login');
  });

  it('limits free try-ons and stored photos', () => {
    expect(APP_CONFIG.freeTryOnLimit).toBe(3);
    expect(APP_CONFIG.maxUserPhotos).toBe(10);
  });
});
