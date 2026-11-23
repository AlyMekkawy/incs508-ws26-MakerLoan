import { Controller, Get, Module } from '@nestjs/common';
import { DatabaseModule } from './database/database.module';

@Controller()
class HealthController {
  @Get('health')
  health() {
    return { ok: true };
  }
}

@Module({ imports: [DatabaseModule], controllers: [HealthController] })
export class AppModule {}
