import { Module } from '@nestjs/common';
import { RequestsController } from './requests.controller';
import { RequestsService } from './requests.service';
import { ItemsModule } from '../items/items.module';
import { ClockModule } from '../clock/clock.module';
import { OverdueModule } from '../overdue/overdue.module';

@Module({
  imports: [ItemsModule, ClockModule, OverdueModule],
  controllers: [RequestsController],
  providers: [RequestsService],
  exports: [RequestsService],
})
export class RequestsModule {}
