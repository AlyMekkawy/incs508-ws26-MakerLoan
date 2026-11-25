import { Controller, Get, Module } from '@nestjs/common';
import { DatabaseModule } from './database/database.module';
import { AuthModule } from './auth/auth.module';
import { Public } from './auth/decorators';
import { ItemsModule } from './items/items.module';
import { LoansModule } from './loans/loans.module';
import { UsersController } from './users/users.controller';
import { ClockModule } from './clock/clock.module';
import { OverdueModule } from './overdue/overdue.module';
import { NotificationsModule } from './notifications/notifications.module';
import { SafetyModule } from './safety/safety.module';
import { RequestsModule } from './requests/requests.module';

@Controller()
class HealthController {
  @Public()
  @Get('health')
  health() {
    return { ok: true };
  }
}

@Module({
  imports: [
    DatabaseModule,
    ClockModule,
    AuthModule,
    ItemsModule,
    LoansModule,
    NotificationsModule,
    OverdueModule,
    SafetyModule,
    RequestsModule,
  ],
  controllers: [HealthController, UsersController],
})
export class AppModule {}
