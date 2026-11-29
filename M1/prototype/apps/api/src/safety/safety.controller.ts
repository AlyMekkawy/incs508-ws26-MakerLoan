import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { CurrentUser, Roles } from '../auth/decorators';
import { AuthUser } from '../auth/auth.service';
import { Role } from '../database/enums';
import { RecordTrainingBody, SafetyQuery, SafetyService } from './safety.service';

/**
 * R14: Safety Officer records and views safety trainings.
 * Deny by default: only SAFETY_OFFICER (+ IT_ADMIN) may access these endpoints.
 */
@Roles(Role.SAFETY_OFFICER)
@Controller('safety-trainings')
export class SafetyController {
  constructor(private safety: SafetyService) {}

  /** POST /safety-trainings {universityId, itemId} */
  @Post()
  record(@Body() body: RecordTrainingBody, @CurrentUser() officer: AuthUser) {
    return this.safety.recordTraining(body, officer);
  }

  /** GET /safety-trainings/lookup?universityId= — lets Safety Officers find a user by university ID. */
  @Get('lookup')
  lookup(@Query('universityId') universityId?: string) {
    return this.safety.lookupUser(universityId);
  }

  /** GET /safety-trainings?universityId=&itemId= */
  @Get()
  list(@Query() query: SafetyQuery) {
    return this.safety.list(query);
  }
}
