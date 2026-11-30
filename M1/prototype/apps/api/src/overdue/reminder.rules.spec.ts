import { LoanStatus, Reminder } from '../database/enums';
import { ReminderLoan, remindersDue } from './reminder.rules';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const checkedOutAt = new Date('2026-11-20T10:00:00Z');
const dueAt = new Date(checkedOutAt.getTime() + 7 * DAY); // a 7-day loan
const at = (msBeforeDue: number) => new Date(dueAt.getTime() - msBeforeDue); // fake clock
const loan = (extra: Partial<ReminderLoan> = {}): ReminderLoan => ({
  checkedOutAt,
  dueAt,
  status: LoanStatus.ACTIVE,
  remindersSent: [],
  ...extra,
});

describe('remindersDue (R11, P3: 4 days and 12 hours before the deadline)', () => {
  it('R11: nothing before the 4-day mark', () => {
    expect(remindersDue(loan(), at(4 * DAY + 1))).toEqual([]);
  });

  it.each([
    [4 * DAY, Reminder.FOUR_DAYS],
    [12 * HOUR, Reminder.TWELVE_HOURS],
  ] as const)('sends the reminder when checkout coincides with its offset', (offset, reminder) => {
    const checkout = at(offset);
    expect(remindersDue(loan({ checkedOutAt: checkout }), checkout)).toEqual([reminder]);
  });

  it('R11: the 4-day reminder is due from exactly dueAt - 4 days', () => {
    expect(remindersDue(loan(), at(4 * DAY))).toEqual([Reminder.FOUR_DAYS]);
    expect(remindersDue(loan(), at(2 * DAY))).toEqual([Reminder.FOUR_DAYS]);
  });

  it('R11: the 12-hour reminder is due from exactly dueAt - 12 hours', () => {
    const sent4 = loan({ remindersSent: [Reminder.FOUR_DAYS] });
    expect(remindersDue(sent4, at(12 * HOUR + 1))).toEqual([]);
    expect(remindersDue(sent4, at(12 * HOUR))).toEqual([Reminder.TWELVE_HOURS]);
  });

  it('R11: no duplicates: an offset already in remindersSent is never due again', () => {
    const both = loan({ remindersSent: [Reminder.FOUR_DAYS, Reminder.TWELVE_HOURS] });
    expect(remindersDue(both, at(HOUR))).toEqual([]);
  });

  it('R11: a clock jump past both marks (still before the deadline) sends both, once each', () => {
    expect(remindersDue(loan(), at(HOUR))).toEqual([Reminder.FOUR_DAYS, Reminder.TWELVE_HOURS]);
  });

  it('R11: no reminder after return, or once the loan is overdue', () => {
    expect(remindersDue(loan({ returnedAt: at(5 * DAY) }), at(HOUR))).toEqual([]);
    expect(remindersDue(loan({ status: LoanStatus.RETURNED }), at(HOUR))).toEqual([]);
    expect(remindersDue(loan({ status: LoanStatus.OVERDUE }), at(HOUR))).toEqual([]);
    expect(remindersDue(loan(), at(0))).toEqual([]);
  });

  it('R11: a loan checked out inside the 4-day window skips the 4-day reminder', () => {
    const short = loan({ checkedOutAt: at(2 * DAY) }); // a 2-day loan
    expect(remindersDue(short, at(2 * DAY - HOUR))).toEqual([]);
    expect(remindersDue(short, at(12 * HOUR))).toEqual([Reminder.TWELVE_HOURS]);
  });
});

/* REVIEW (R11): strong pure-rule coverage of both P3 offsets and edge cases. No changes. Passes. */
