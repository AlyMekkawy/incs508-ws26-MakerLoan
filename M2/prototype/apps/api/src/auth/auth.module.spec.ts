import { getJwtSecret } from './auth.module';

describe('getJwtSecret', () => {
  it('uses the development fallback but requires a strong production secret', () => {
    expect(getJwtSecret({ NODE_ENV: 'test' })).toBe('dev-only-secret');
    expect(() => getJwtSecret({ NODE_ENV: 'production' })).toThrow(
      'JWT_SECRET must be set to at least 32 characters in production.',
    );
    expect(() => getJwtSecret({ NODE_ENV: 'production', JWT_SECRET: 'change-me' })).toThrow(
      'JWT_SECRET must be set to at least 32 characters in production.',
    );
    expect(getJwtSecret({ NODE_ENV: 'production', JWT_SECRET: 'x'.repeat(32) })).toBe(
      'x'.repeat(32),
    );
  });
});

/* REVIEW (security config): not a requirement test; no changes. Passes. */
