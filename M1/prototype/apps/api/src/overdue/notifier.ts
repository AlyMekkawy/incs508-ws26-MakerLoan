import { Inject, Injectable, Optional } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { EmailOutbox, Notification } from '../database/schemas';

/**
 * Member 2 registers their service under this token in a @Global() module:
 *   { provide: NOTIFICATIONS_SERVICE, useExisting: NotificationsService }
 * Until then (or in isolation), F4 writes the in-app notification and the simulated email itself,
 * matching the team decision: in-app notification + simulated email inbox, no real email/SMS.
 */
export const NOTIFICATIONS_SERVICE = 'NotificationsService';
export interface NotificationsPort {
  send(userId: string, type: string, message: string): Promise<unknown> | unknown;
}

export const NotificationType = {
  RETURN_REMINDER: 'RETURN_REMINDER',
  OVERDUE: 'OVERDUE',
  FINE_PAID: 'FINE_PAID',
} as const;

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

function subjectFor(type: string) {
  switch (type) {
    case NotificationType.RETURN_REMINDER:
      return 'return reminder';
    case NotificationType.OVERDUE:
      return 'item overdue';
    case NotificationType.FINE_PAID:
      return 'fine payment recorded';
    default:
      return type.toLowerCase().replace(/_/g, ' ');
  }
}

/** Dates in messages, in the university's time zone. */
export const formatDue = (d: Date) =>
  d.toLocaleString('en-GB', {
    timeZone: 'Africa/Cairo',
    dateStyle: 'medium',
    timeStyle: 'short',
  });
