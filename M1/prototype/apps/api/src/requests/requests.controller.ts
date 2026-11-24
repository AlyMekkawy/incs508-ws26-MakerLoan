import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { CurrentUser, Roles } from '../auth/decorators';
import { AuthUser } from '../auth/auth.service';
import { Role } from '../database/enums';
import { CreateRequestBody, DenyRequestBody, RequestsService } from './requests.service';

@Controller('requests')
export class RequestsController {
  constructor(private requestsService: RequestsService) {}

  /** R02, R08, R12, R15: Student / borrower submits a request */
  @Post()
  create(@Body() body: CreateRequestBody, @CurrentUser() user: AuthUser) {
    return this.requestsService.create(body, user);
  }

  /** Current user's requests */
  @Get('mine')
  mine(@CurrentUser() user: AuthUser) {
    return this.requestsService.mine(user.id);
  }

  /** Loan Desk worker lists requests */
  @Roles(Role.LOAN_DESK)
  @Get()
  list(@Query('status') status?: string) {
    return this.requestsService.list({ status });
  }

  /** R10: Loan Desk worker approves a request */
  @Roles(Role.LOAN_DESK)
  @Post(':id/approve')
  approve(@Param('id') id: string, @CurrentUser() desk: AuthUser) {
    return this.requestsService.approve(id, desk);
  }

  /** R10: Loan Desk worker denies a request */
  @Roles(Role.LOAN_DESK)
  @Post(':id/deny')
  deny(@Param('id') id: string, @Body() body: DenyRequestBody, @CurrentUser() desk: AuthUser) {
    return this.requestsService.deny(id, body, desk);
  }

  /** Cancel a request */
  @Post(':id/cancel')
  cancel(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.requestsService.cancel(id, user);
  }
}
