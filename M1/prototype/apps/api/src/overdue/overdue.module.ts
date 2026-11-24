import { Global, Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { DemoController } from './demo.controller';
import { LoanMonitorService } from './loan-monitor.service';
import { Notifier } from './notifier';
import { RemindersService } from './reminders.service';

/** F4 Overdue Handling: reminders (R11), overdue marking + blocking (R12), fines (R13). */
@Global()
@Module({
  imports: [ScheduleModule.forRoot()],
  controllers: [DemoController],
  providers: [Notifier, RemindersService, LoanMonitorService],
  exports: [LoanMonitorService],
})
export class OverdueModule {}
