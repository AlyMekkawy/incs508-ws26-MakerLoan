import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  NotFoundException,
  Post,
} from '@nestjs/common';
import { Public } from '../auth/decorators';
import { ClockService } from '../clock/clock.service';
import { LoanMonitorService } from './loan-monitor.service';

const demoEnabled = () => process.env.NODE_ENV !== 'production';
const MAX_HOURS = 24 * 365;

/**
 * Demo clock, so reminders, overdue marking and fines can be shown without waiting days.
 * Disabled (404) when NODE_ENV=production. Needs a signed-in user (any role).
 */
@Controller('demo')
export class DemoController {
  constructor(
    private clock: ClockService,
    private monitor: LoanMonitorService,
  ) {}

  @Public()
  @Get('clock')
  status() {
    return { enabled: demoEnabled(), ...this.state() };
  }

  /** Moves the clock forward and runs the reminder/overdue checks straight away. */
  @Post('advance-time')
  @HttpCode(200)
  async advance(@Body() body: { hours?: unknown }) {
    this.assertEnabled();
    const hours = Number(body?.hours);
    if (body?.hours === undefined || !Number.isFinite(hours) || hours <= 0 || hours > MAX_HOURS) {
      throw new BadRequestException(`hours must be a number between 0 and ${MAX_HOURS}.`);
    }
    this.clock.advanceHours(hours);
    const checks = await this.monitor.runAfterClockAdvance();
    return { ...this.state(), ...checks };
  }

  @Post('reset-time')
  @HttpCode(200)
  reset() {
    this.assertEnabled();
    this.clock.reset();
    return this.state();
  }

  private state() {
    return { now: this.clock.now().toISOString(), offsetHours: this.clock.offsetHours };
  }

  private assertEnabled() {
    if (!demoEnabled()) throw new NotFoundException('Demo endpoints are disabled in production.');
  }
}
