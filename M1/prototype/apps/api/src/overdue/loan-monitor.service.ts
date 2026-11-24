import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ClockService } from '../clock/clock.service';
import { RemindersService } from './reminders.service';

export interface CheckResult {
  remindersSent: number;
}

/** The F4 scheduler: every minute (and on start-up, and after the demo clock moves). */
@Injectable()
export class LoanMonitorService implements OnApplicationBootstrap {
  private readonly log = new Logger(LoanMonitorService.name);
  private running: Promise<CheckResult> | null = null;

  constructor(
    private clock: ClockService,
    private reminders: RemindersService,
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

  private async check(): Promise<CheckResult> {
    const now = this.clock.now();
    const remindersSent = await this.reminders.sendDueReminders(now);
    return { remindersSent };
  }
}
