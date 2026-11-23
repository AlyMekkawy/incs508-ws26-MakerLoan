import { Controller, Get, Module } from '@nestjs/common';
import { DatabaseModule } from './database/database.module';
import { AuthModule } from './auth/auth.module';
import { Public } from './auth/decorators';
import { ItemsModule } from './items/items.module';
import { LoansModule } from './loans/loans.module';

@Controller()
class HealthController {
  @Public()
  @Get('health')
  health() {
    return { ok: true };
  }
}

@Module({
  imports: [DatabaseModule, AuthModule, ItemsModule, LoansModule],
  controllers: [HealthController],
})
export class AppModule {}
