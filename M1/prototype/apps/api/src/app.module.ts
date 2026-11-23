import { Controller, Get, Module } from '@nestjs/common';
import { DatabaseModule } from './database/database.module';
import { AuthModule } from './auth/auth.module';
import { Public } from './auth/decorators';

@Controller()
class HealthController {
  @Public()
  @Get('health')
  health() {
    return { ok: true };
  }
}

@Module({ imports: [DatabaseModule, AuthModule], controllers: [HealthController] })
export class AppModule {}
