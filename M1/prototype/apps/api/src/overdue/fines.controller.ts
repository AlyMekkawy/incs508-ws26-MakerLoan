import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { CurrentUser, Roles } from '../auth/decorators';
import { AuthUser } from '../auth/auth.service';
import { Role } from '../database/enums';
import { FineQuery, FinesService, PayBody } from './fines.service';

@Controller('fines')
export class FinesController {
  constructor(private fines: FinesService) {}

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

  /** R12: only a Finance Officer (+ IT Admin) records a payment; Loan Desk gets 403. */
  @Roles(Role.FINANCE_OFFICER)
  @Post(':id/pay')
  @HttpCode(200)
  pay(@Param('id') id: string, @Body() body: PayBody) {
    return this.fines.pay(id, body);
  }
}
