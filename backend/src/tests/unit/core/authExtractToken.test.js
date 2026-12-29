const authMiddleware = require('../../../middleware/auth');

describe('extractToken', () => {
  const baseReq = () => ({
    headers: {},
    query: {},
    cookies: {}
  });

  it('reads a Bearer token from the Authorization header', () => {
    const req = baseReq();
    req.headers.authorization = 'Bearer abc.def.ghi';
    expect(authMiddleware.extractToken(req)).toBe('abc.def.ghi');
  });

  it('reads the httpOnly auth cookie when no header is present', () => {
    const req = baseReq();
    req.cookies.authToken = 'cookie-token';
    expect(authMiddleware.extractToken(req)).toBe('cookie-token');
  });

  it('does not accept query tokens on normal HTTP requests', () => {
    const req = baseReq();
    req.query.token = 'leaky-token';
    expect(authMiddleware.extractToken(req)).toBeNull();
  });

  it('accepts query tokens only for websocket upgrades', () => {
    const req = baseReq();
    req.query.token = 'ws-token';
    req.headers.upgrade = 'websocket';
    expect(authMiddleware.extractToken(req)).toBe('ws-token');
  });
});
