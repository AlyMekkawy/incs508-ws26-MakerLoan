import { Global, Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { FINES_SERVICE } from '../loans/loans.service';
import { DemoController } from './demo.controller';
import { FinesController } from './fines.controller';
import { FinesService } from './fines.service';
import { LoanMonitorService } from './loan-monitor.service';
import { PaymentsReportService } from './payments-report.service';
import { Notifier } from './notifier';
import { RemindersService } from './reminders.service';

/** F4 Overdue Handling: reminders (R11), overdue marking + blocking (R12), fines (R13).
 *  F6 Financial Management: fine payments (R19, R20), payment report and CSV (R17, R18). */
@Global()
@Module({
  imports: [ScheduleModule.forRoot()],
  controllers: [DemoController, FinesController],
  providers: [
    Notifier,
    RemindersService,
    FinesService,
    PaymentsReportService,
    LoanMonitorService,
    // LoansService calls onReturn through this token (Member 1's hook).
    { provide: FINES_SERVICE, useExisting: FinesService },
  ],
  // FinesService.isBlocked / assertCanRequest for POST /requests (P3-01).
  exports: [FinesService, FINES_SERVICE, LoanMonitorService],
})
export class OverdueModule {}
