import { Global, Module } from '@nestjs/common';
import { ClockService } from './clock.service';

/** Global: any service can inject ClockService and call clock.now() instead of new Date(). */
@Global()
@Module({ providers: [ClockService], exports: [ClockService] })
export class ClockModule {}
