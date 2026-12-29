const ValidationMiddleware = require('../../../middleware/validation');
const { ValidationError } = require('../../../middleware/errorHandler');

describe('ValidationMiddleware.validateImageFile', () => {
  it('accepts a JPEG under the size limit', () => {
    const next = jest.fn();
    ValidationMiddleware.validateImageFile(
      { file: { mimetype: 'image/jpeg', size: 2048 } },
      {},
      next
    );
    expect(next).toHaveBeenCalledWith();
  });

  it('rejects unsupported MIME types', () => {
    const next = jest.fn();
    ValidationMiddleware.validateImageFile(
      { file: { mimetype: 'application/pdf', size: 2048 } },
      {},
      next
    );
    expect(next.mock.calls[0][0]).toBeInstanceOf(ValidationError);
  });

  it('rejects files larger than 10MB', () => {
    const next = jest.fn();
    ValidationMiddleware.validateImageFile(
      { files: [{ mimetype: 'image/png', size: 10 * 1024 * 1024 + 1 }] },
      {},
      next
    );
    expect(next.mock.calls[0][0]).toBeInstanceOf(ValidationError);
  });
});
