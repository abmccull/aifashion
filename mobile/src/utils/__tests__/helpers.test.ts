import { clamp, debounce, generateId, isValidEmail, lerp, sleep } from '../index';

describe('mobile helpers', () => {
  it('validates email addresses', () => {
    expect(isValidEmail('dev@example.com')).toBe(true);
    expect(isValidEmail('not-an-email')).toBe(false);
  });

  it('clamps numbers into range', () => {
    expect(clamp(12, 0, 10)).toBe(10);
    expect(clamp(-2, 0, 10)).toBe(0);
    expect(clamp(4, 0, 10)).toBe(4);
  });

  it('interpolates between two values', () => {
    expect(lerp(0, 10, 0.5)).toBe(5);
  });

  it('generates non-empty ids', () => {
    expect(generateId().length).toBeGreaterThan(4);
  });

  it('resolves sleep after the requested delay', async () => {
    const start = Date.now();
    await sleep(20);
    expect(Date.now() - start).toBeGreaterThanOrEqual(15);
  });

  it('debounces repeated calls', () => {
    jest.useFakeTimers();
    const fn = jest.fn();
    const debounced = debounce(fn, 50);

    debounced();
    debounced();
    expect(fn).not.toHaveBeenCalled();

    jest.advanceTimersByTime(50);
    expect(fn).toHaveBeenCalledTimes(1);
    jest.useRealTimers();
  });
});
