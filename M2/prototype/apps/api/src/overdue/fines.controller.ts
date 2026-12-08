import { Body, Controller, Get, Header, HttpCode, Param, Post, Query } from '@nestjs/common';
import { CurrentUser, Roles } from '../auth/decorators';
import { AuthUser } from '../auth/auth.service';
import { Role } from '../database/enums';
import { FineQuery, FinesService, PaymentBody } from './fines.service';
import { PaymentsQuery, PaymentsReportService } from './payments-report.service';

@Controller('fines')
export class FinesController {
  constructor(
    private fines: FinesService,
    private payments: PaymentsReportService,
  ) {}

  /** Any signed-in user: their own fines (R12, R13). */
  @Get('mine')
  mine(@CurrentUser() user: AuthUser) {
    return this.fines.mine(user.id);
  }

  /** Finance Officer and Loan Desk (+ IT Admin): fines by borrower and/or paid status. */
  @Roles(Role.FINANCE_OFFICER, Role.LOAN_DESK)
  @Get()
  list(@Query() query: FineQuery) {
    return this.fines.list(query);
  }

  /** R17: paid fines in a payment-date range (Finance Officer + IT Admin). */
  @Roles(Role.FINANCE_OFFICER)
  @Get('payments')
  paymentReport(@Query() query: PaymentsQuery) {
    return this.payments.report(query);
  }

  /** R18: the same report as a CSV download. */
  @Roles(Role.FINANCE_OFFICER)
  @Get('payments/export')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="fine-payments.csv"')
  exportPayments(@Query() query: PaymentsQuery) {
    return this.payments.exportCsv(query);
  }

  /** R19 + R20: only a Finance Officer (+ IT Admin) records a full payment; Loan Desk gets 403. */
  @Roles(Role.FINANCE_OFFICER)
  @Post(':id/pay')
  @HttpCode(200)
  pay(@Param('id') id: string, @Body() body: PaymentBody) {
    return this.fines.pay(id, body);
  }
}
