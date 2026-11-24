import { Inject, Injectable, Optional } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { EmailOutbox, Notification } from '../database/schemas';
import { NotificationType, subjectFor } from '../notifications/notifications.service';

export { NotificationType };

/**
 * NotificationsModule (P4-02, Member 2) registers NotificationsService under this token, so in the
 * app every send() goes through it. The direct writes below are only a fallback for modules
 * tested without NotificationsModule.
 */
export const NOTIFICATIONS_SERVICE = 'NotificationsService';
export interface NotificationsPort {
  send(userId: string, type: string, message: string): Promise<unknown> | unknown;
}

@Injectable()
export class Notifier {
  constructor(
    @InjectModel(Notification.name) private notifications: Model<Notification>,
    @InjectModel(EmailOutbox.name) private outbox: Model<EmailOutbox>,
    @Optional() @Inject(NOTIFICATIONS_SERVICE) private external?: NotificationsPort,
  ) {}

  async send(userId: string | Types.ObjectId, type: string, message: string) {
    const id = String(userId);
    if (this.external) return this.external.send(id, type, message);
    await this.notifications.create({ userId: id, type, message });
    await this.outbox.create({
      toUserId: id,
      subject: `MakerLoan: ${subjectFor(type)}`,
      body: message,
    });
  }
}

/** Dates in messages, in the university's time zone. */
export const formatDue = (d: Date) =>
  d.toLocaleString('en-GB', {
    timeZone: 'Africa/Cairo',
    dateStyle: 'medium',
    timeStyle: 'short',
  });
