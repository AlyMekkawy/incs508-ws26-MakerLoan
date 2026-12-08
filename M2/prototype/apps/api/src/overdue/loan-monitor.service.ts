import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ClockService } from '../clock/clock.service';
import { RemindersService } from './reminders.service';
import { FinesService } from './fines.service';
import { ItemsService } from '../items/items.service';

export interface CheckResult {
  remindersSent: number;
  markedOverdue: number;
  finesUpdated: number;
}

/** The F4 scheduler: every minute (and on start-up, and after the demo clock moves). */
@Injectable()
export class LoanMonitorService implements OnApplicationBootstrap {
  private readonly log = new Logger(LoanMonitorService.name);
  private running: Promise<CheckResult> | null = null;

  constructor(
    private clock: ClockService,
    private reminders: RemindersService,
    private fines: FinesService,
    private items: ItemsService,
  ) {}

  async onApplicationBootstrap() {
    await this.runChecks();
  }

  @Cron(CronExpression.EVERY_MINUTE)
  async tick() {
    try {
      await this.runChecks();
    } catch (e) {
      this.log.error(`Loan checks failed: ${(e as Error).message}`);
    }
  }

  /** One pass at clock.now(). Overlapping calls wait for the pass already running. */
  runChecks(): Promise<CheckResult> {
    if (!this.running) {
      this.running = this.check().finally(() => (this.running = null));
    }
    return this.running;
  }

  /** A clock advance needs a pass that starts after the new time is set. */
  async runAfterClockAdvance(): Promise<CheckResult> {
    if (this.running) await this.running;
    return this.runChecks();
  }

  private async check(): Promise<CheckResult> {
    const now = this.clock.now();
    await this.items.releaseExpiredReservations();
    const remindersSent = await this.reminders.sendDueReminders(now); // R11
    const markedOverdue = await this.fines.markOverdue(now); // R12
    const finesUpdated = await this.fines.refreshFines(now); // R13
    return { remindersSent, markedOverdue, finesUpdated };
  }
}
