import { Injectable } from '@nestjs/common';

const HOUR_MS = 60 * 60 * 1000;

/**
 * The one source of "now" for time-based behaviour (loans, reminders, overdue, fines).
 * Real time plus a demo offset, so the demo can jump ahead days without waiting.
 * The offset can only be changed through /demo/* routes, which are off in production.
 */
@Injectable()
export class ClockService {
  private offsetMs = 0;

  now(): Date {
    return new Date(Date.now() + this.offsetMs);
  }

  /** Moves the demo clock forward. */
  advanceHours(hours: number) {
    this.offsetMs += hours * HOUR_MS;
  }

  /** Back to real time. */
  reset() {
    this.offsetMs = 0;
  }

  get offsetHours() {
    return this.offsetMs / HOUR_MS;
  }
}
