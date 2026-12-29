const {
  errorHandler,
  asyncHandler,
  ValidationError,
  AuthenticationError,
  NotFoundError
} = require('../../../middleware/errorHandler');

describe('errorHandler core behavior', () => {
  const createRes = () => {
    const res = {
      status: jest.fn(() => res),
      json: jest.fn(() => res)
    };
    return res;
  };

  const req = {
    originalUrl: '/v1/try-on',
    method: 'POST',
    ip: '127.0.0.1',
    get: () => 'jest',
    body: {},
    params: {},
    query: {}
  };

  it('returns the operational status and code for validation errors', () => {
    const res = createRes();
    errorHandler(new ValidationError('Bad input', [{ field: 'style' }]), req, res, jest.fn());

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      error: 'Bad input',
      code: 'VALIDATION_ERROR',
      details: [{ field: 'style' }]
    }));
  });

  it('maps missing auth to 401', () => {
    const res = createRes();
    errorHandler(new AuthenticationError(), req, res, jest.fn());
    expect(res.status).toHaveBeenCalledWith(401);
  });

  it('maps missing resources to 404', () => {
    const res = createRes();
    errorHandler(new NotFoundError('Look'), req, res, jest.fn());
    expect(res.status).toHaveBeenCalledWith(404);
  });

  it('forwards rejected promises from async handlers', async () => {
    const next = jest.fn();
    const wrapped = asyncHandler(async () => {
      throw new Error('boom');
    });

    await wrapped(req, createRes(), next);
    expect(next).toHaveBeenCalledWith(expect.any(Error));
  });
});
