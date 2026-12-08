import { parseDateOnly, startOfUtcDay, toDateOnly } from './dates';

describe('date helpers', () => {
  it('parses a valid YYYY-MM-DD to UTC midnight and tolerates surrounding spaces', () => {
    expect(parseDateOnly(' 2026-03-10 ')?.toISOString()).toBe('2026-03-10T00:00:00.000Z');
  });

  it('rejects non-strings, other formats and dates that do not exist', () => {
    for (const bad of [
      undefined,
      null,
      5,
      '',
      '2026-3-1',
      '2026-02-30',
      '2026-13-01',
      '2026-03-10T00:00:00Z',
    ]) {
      expect(parseDateOnly(bad)).toBeNull();
    }
  });

  it('formats and truncates in UTC', () => {
    const d = new Date('2026-03-10T23:59:59Z');
    expect(toDateOnly(d)).toBe('2026-03-10');
    expect(startOfUtcDay(d).toISOString()).toBe('2026-03-10T00:00:00.000Z');
  });
});
