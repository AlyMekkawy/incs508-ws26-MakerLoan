import { calculateFine, countLateDays, fineForLateDays } from './fine.calculator';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const due = new Date('2026-11-20T12:00:00Z');
const after = (ms: number) => new Date(due.getTime() + ms);

describe('calculateFine (R13, P4: 100 EGP first late day, +50 each additional day)', () => {
  it.each([
    { when: '1 day before the deadline', offset: -DAY, days: 0, egp: 0 },
    { when: 'exactly at the deadline', offset: 0, days: 0, egp: 0 },
    { when: '1 ms late', offset: 1, days: 1, egp: 100 },
    { when: '1 hour late (started day counts as full)', offset: HOUR, days: 1, egp: 100 },
    { when: 'exactly 24 hours late', offset: DAY, days: 1, egp: 100 },
    { when: '25 hours late', offset: 25 * HOUR, days: 2, egp: 150 },
    { when: '2 days late', offset: 2 * DAY, days: 2, egp: 150 },
    { when: '3 days late', offset: 3 * DAY, days: 3, egp: 200 },
    { when: '7 days late', offset: 7 * DAY, days: 7, egp: 400 },
    { when: '7 days and 1 minute late', offset: 7 * DAY + 60_000, days: 8, egp: 450 },
  ])('R13: $when -> $days late day(s), $egp EGP', ({ offset, days, egp }) => {
    expect(countLateDays(due, after(offset))).toBe(days);
    expect(calculateFine(due, after(offset))).toBe(egp);
  });

  it('R13: day 1 = 100, day 2 = 150, day 3 = 200, day 7 = 400', () => {
    expect([1, 2, 3, 7].map(fineForLateDays)).toEqual([100, 150, 200, 400]);
    expect(fineForLateDays(0)).toBe(0);
  });
});

/* REVIEW (R13): strong P4 boundary table (deadline, 1 ms, 24 h, 25 h, day 7, day 8).
   No changes. Passes. */
