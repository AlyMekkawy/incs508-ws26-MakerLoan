/**
 * R13 / P4: the overdue fine timetable. This is the ONLY place fine amounts are calculated;
 * the scheduler, the return hook and every API response use it (no duplicate math).
 *
 *   not late            ->   0 EGP
 *   late day 1          -> 100 EGP
 *   each further day    -> + 50 EGP   (day n = 100 + 50 × (n − 1))
 *
 * Team decision: any started late day counts as a full day,
 * so 1 minute late = day 1 and 24 h + 1 minute late = day 2.
 */
export const FINE_FIRST_DAY_EGP = 100;
export const FINE_EXTRA_DAY_EGP = 50;

const DAY_MS = 24 * 60 * 60 * 1000;

/** Number of started late days between the deadline and `now` (0 if not late). */
export function countLateDays(dueAt: Date, now: Date): number {
  const lateMs = now.getTime() - dueAt.getTime();
  if (lateMs <= 0) return 0;
  return Math.ceil(lateMs / DAY_MS);
}

/** Fine in EGP for a loan due at `dueAt`, as of `now` (or the return time). */
export function calculateFine(dueAt: Date, now: Date): number {
  return fineForLateDays(countLateDays(dueAt, now));
}

/** P4 applied to a whole number of late days. */
export function fineForLateDays(lateDays: number): number {
  if (lateDays <= 0) return 0;
  return FINE_FIRST_DAY_EGP + FINE_EXTRA_DAY_EGP * (lateDays - 1);
}
