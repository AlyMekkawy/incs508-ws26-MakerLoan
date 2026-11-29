import { LoanStatus, Reminder } from '../database/enums';

const HOUR_MS = 60 * 60 * 1000;

/** R11 / P3: reminders go out 4 days and 12 hours before the return deadline. */
export const REMINDER_OFFSETS_MS: Record<Reminder, number> = {
  [Reminder.FOUR_DAYS]: 4 * 24 * HOUR_MS,
  [Reminder.TWELVE_HOURS]: 12 * HOUR_MS,
};

export const REMINDER_LABEL: Record<Reminder, string> = {
  [Reminder.FOUR_DAYS]: '4 days',
  [Reminder.TWELVE_HOURS]: '12 hours',
};

export interface ReminderLoan {
  checkedOutAt: Date;
  dueAt: Date;
  returnedAt?: Date | null;
  status: LoanStatus;
  remindersSent?: Reminder[];
}

/**
 * Which reminders are due for this loan right now (pure, so it is tested with a fake clock).
 *
 * - An offset is due once now >= dueAt - offset and it has not been sent yet.
 * - Only while the loan is ACTIVE, not returned and not yet past the deadline
 *   (once overdue, the overdue notice replaces reminders).
 * - Team decision: an offset that had already passed when the item was checked out is skipped
 *   (a 2-day loan gets only the 12-hour reminder, not a "4 days left" message).
 */
export function remindersDue(loan: ReminderLoan, now: Date): Reminder[] {
  if (loan.returnedAt || loan.status !== LoanStatus.ACTIVE) return [];
  const t = now.getTime();
  const due = loan.dueAt.getTime();
  if (t >= due) return [];
  const sent = loan.remindersSent ?? [];
  return (Object.keys(REMINDER_OFFSETS_MS) as Reminder[]).filter((r) => {
    const sendAt = due - REMINDER_OFFSETS_MS[r];
    return !sent.includes(r) && t >= sendAt && loan.checkedOutAt.getTime() <= sendAt;
  });
}
