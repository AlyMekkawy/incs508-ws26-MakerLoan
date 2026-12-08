import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Item, Loan } from '../database/schemas';
import { LoanStatus, Reminder } from '../database/enums';
import { formatDue, Notifier, NotificationType } from './notifier';
import { REMINDER_LABEL, REMINDER_OFFSETS_MS, remindersDue } from './reminder.rules';

const LONGEST_OFFSET_MS = Math.max(...Object.values(REMINDER_OFFSETS_MS));

/** R11: sends each return reminder (4 days, 12 hours) exactly once per loan. */
@Injectable()
export class RemindersService {
  constructor(
    @InjectModel(Loan.name) private loans: Model<Loan>,
    @InjectModel(Item.name) private items: Model<Item>,
    private notifier: Notifier,
  ) {}

  /** Returns how many reminders were sent. Safe to run any number of times. */
  async sendDueReminders(now: Date): Promise<number> {
    const candidates = await this.loans.find({
      status: LoanStatus.ACTIVE,
      returnedAt: null,
      dueAt: { $gt: now, $lte: new Date(now.getTime() + LONGEST_OFFSET_MS) },
    });
    let sent = 0;
    for (const loan of candidates) {
      for (const reminder of remindersDue(loan, now)) {
        if (await this.claim(String(loan._id), reminder)) {
          await this.notify(loan, reminder);
          sent++;
        }
      }
    }
    return sent;
  }

  /**
   * Atomically records the reminder as sent. Only the caller that flips it gets true,
   * so two overlapping runs can never send the same reminder twice. Also refuses if the
   * loan was returned meanwhile.
   */
  private async claim(loanId: string, reminder: Reminder) {
    const res = await this.loans.updateOne(
      { _id: loanId, status: LoanStatus.ACTIVE, remindersSent: { $ne: reminder } },
      { $addToSet: { remindersSent: reminder } },
    );
    return res.modifiedCount === 1;
  }

  private async notify(loan: Loan, reminder: Reminder) {
    const item = await this.items.findById(loan.itemId, 'name');
    const what = item?.name ?? 'your borrowed item';
    await this.notifier.send(
      loan.borrowerId,
      NotificationType.RETURN_REMINDER,
      `Reminder: ${what} is due back in ${REMINDER_LABEL[reminder]}, on ${formatDue(loan.dueAt)}. ` +
        `Late returns are fined 100 EGP for the first day and 50 EGP for each extra day.`,
    );
  }
}
