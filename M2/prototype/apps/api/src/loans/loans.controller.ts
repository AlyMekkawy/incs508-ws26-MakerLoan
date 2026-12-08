import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { CurrentUser, Roles } from '../auth/decorators';
import { AuthUser } from '../auth/auth.service';
import { Role } from '../database/enums';
import { CheckoutBody, LoansService } from './loans.service';

@Roles(Role.LOAN_DESK)
@Controller('loans')
export class LoansController {
  constructor(private loans: LoansService) {}

  @Post('checkout')
  checkout(@Body() body: CheckoutBody, @CurrentUser() user: AuthUser) {
    return this.loans.checkout(body, user);
  }

  @Post(':id/return')
  @HttpCode(200)
  return(@Param('id') id: string) {
    return this.loans.return(id);
  }

  @Get()
  list(@Query() query: { status?: string; borrowerUniversityId?: string }) {
    return this.loans.list(query);
  }
}
