const ValidationMiddleware = require('../../../middleware/validation');

describe('ValidationMiddleware.handleValidationResult', () => {
  it('calls next when there are no validation errors', () => {
    const req = {
      originalUrl: '/v1/looks',
      method: 'POST',
      ip: '127.0.0.1',
      get: () => 'jest'
    };
    const next = jest.fn();

    ValidationMiddleware.handleValidationResult(req, {}, next);
    expect(next).toHaveBeenCalledWith();
  });
});
