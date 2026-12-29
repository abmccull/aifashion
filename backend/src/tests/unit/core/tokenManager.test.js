const tokenManager = require('../../../security/tokenManager');

describe('tokenManager', () => {
  it('generates and verifies an access token', () => {
    const issued = tokenManager.generateAccessToken({ userId: 'user-123', email: 'dev@example.com' });
    expect(issued.token).toEqual(expect.any(String));
    expect(issued.tokenId).toEqual(expect.any(String));

    const verified = tokenManager.verifyToken(issued.token);
    expect(verified.userId).toBe('user-123');
    expect(verified.type).toBe('access');
  });

  it('generates a refresh token without leaking familyId into JWT sign options', () => {
    const issued = tokenManager.generateRefreshToken(
      { userId: 'user-123' },
      { familyId: 'family-1' }
    );

    expect(issued.familyId).toBe('family-1');
    const verified = tokenManager.verifyToken(issued.token);
    expect(verified.userId).toBe('user-123');
    expect(verified.type).toBe('refresh');
    expect(verified.fid).toBe('family-1');
  });

  it('rejects a tampered token', () => {
    const issued = tokenManager.generateAccessToken({ userId: 'user-123' });
    expect(() => tokenManager.verifyToken(`${issued.token}x`)).toThrow();
  });
});
