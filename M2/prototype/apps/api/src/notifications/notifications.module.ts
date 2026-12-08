import { Global, Module } from '@nestjs/common';
import { NOTIFICATIONS_SERVICE } from '../overdue/notifier';
import { NotificationsController, OutboxController } from './notifications.controller';
import { NotificationsService } from './notifications.service';

/**
 * P4-02: in-app notifications + simulated email inbox. @Global so every module can inject
 * NotificationsService. F4's Notifier finds it through the NOTIFICATIONS_SERVICE token.
 */
@Global()
@Module({
  controllers: [NotificationsController, OutboxController],
  providers: [
    NotificationsService,
    { provide: NOTIFICATIONS_SERVICE, useExisting: NotificationsService },
  ],
  exports: [NotificationsService, NOTIFICATIONS_SERVICE],
})
export class NotificationsModule {}
