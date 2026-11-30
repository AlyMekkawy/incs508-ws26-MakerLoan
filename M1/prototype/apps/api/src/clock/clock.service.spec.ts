import { ClockService } from './clock.service';

describe('ClockService (unit)', () => {
  it('advances hours and resets back to real time', () => {
    const clock = new ClockService();
    expect(clock.offsetHours).toBe(0);

    const before = Date.now();
    clock.advanceHours(24);
    expect(clock.offsetHours).toBe(24);
    expect(clock.now().getTime()).toBeGreaterThanOrEqual(before + 24 * 3600 * 1000 - 50);

    clock.advanceHours(12);
    expect(clock.offsetHours).toBe(36);

    clock.reset();
    expect(clock.offsetHours).toBe(0);
    expect(Math.abs(clock.now().getTime() - Date.now())).toBeLessThan(100);
  });
});

/* REVIEW (demo clock unit): supports R11-R13 tests; no changes. Passes. */
