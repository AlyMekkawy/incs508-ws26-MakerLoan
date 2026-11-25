import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model, Types } from 'mongoose';
import { EmailOutbox, Notification, User } from '../database/schemas';

/** Notification types used across the app. Add new ones here so the email subject is right. */
export const NotificationType = {
  REQUEST_APPROVED: 'REQUEST_APPROVED',
  REQUEST_DENIED: 'REQUEST_DENIED',
  REQUEST_CANCELLED: 'REQUEST_CANCELLED',
  RETURN_REMINDER: 'RETURN_REMINDER',
  OVERDUE: 'OVERDUE',
  FINE_PAID: 'FINE_PAID',
} as const;

/** Subject line of the simulated email for a notification type. */
export function subjectFor(type: string) {
  switch (type) {
    case NotificationType.REQUEST_APPROVED:
      return 'borrow request approved';
    case NotificationType.REQUEST_DENIED:
      return 'borrow request denied';
    case NotificationType.REQUEST_CANCELLED:
      return 'approved request cancelled';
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

/** A notification as the API returns it. */
export interface NotificationView {
  id: string;
  userId: string;
  type: string;
  message: string;
  read: boolean;
  readAt?: Date;
  createdAt: Date;
}

/**
 * The ONLY way to notify a user (R10, R11). One call stores:
 *   1. the in-app notification (bell + /notifications), and
 *   2. a simulated email in EmailOutbox (/outbox) — no real email or SMS is sent,
 * and logs the email to the API console as the demo "delivery channel".
 *
 * Usage from any module (this module is @Global):
 *   constructor(private notifications: NotificationsService) {}
 *   await this.notifications.send(userId, NotificationType.REQUEST_APPROVED, 'Your request …');
 */
@Injectable()
export class NotificationsService {
  private readonly logger = new Logger('Notifications');

  constructor(
    @InjectModel(Notification.name) private notifications: Model<Notification>,
    @InjectModel(EmailOutbox.name) private outboxModel: Model<EmailOutbox>,
    @InjectModel(User.name) private users: Model<User>,
  ) {}

  async send(
    userId: string | Types.ObjectId,
    type: string,
    message: string,
  ): Promise<NotificationView> {
    const id = String(userId);
    if (!isValidObjectId(id)) throw new BadRequestException('Invalid userId.');
    const subject = `MakerLoan: ${subjectFor(type)}`;
    const notification = await this.notifications.create({ userId: id, type, message });
    await this.outboxModel.create({ toUserId: id, subject, body: message });

    const user = await this.users.findById(id, 'universityId email');
    const to = user ? `${user.universityId} <${user.email}>` : id;
    this.logger.log(`[simulated email → ${to}] ${subject} — ${message}`);
    return present(notification);
  }

  /** GET /notifications: the caller's notifications, newest first. */
  async mine(userId: string): Promise<NotificationView[]> {
    const list = await this.notifications.find({ userId }).sort({ createdAt: -1, _id: -1 });
    return list.map((n) => present(n));
  }

  async unreadCount(userId: string) {
    return { count: await this.notifications.countDocuments({ userId, readAt: null }) };
  }

  /** POST /notifications/:id/read. Someone else's notification is reported as not found. */
  async markRead(userId: string, id: string) {
    if (!isValidObjectId(id)) throw new BadRequestException('Invalid notification id.');
    const n = await this.notifications.findOne({ _id: id, userId });
    if (!n) throw new NotFoundException('Notification not found.');
    if (!n.readAt) {
      n.readAt = new Date();
      await n.save();
    }
    return present(n);
  }

  /** POST /notifications/read-all */
  async markAllRead(userId: string) {
    const res = await this.notifications.updateMany(
      { userId, readAt: null },
      { $set: { readAt: new Date() } },
    );
    return { updated: res.modifiedCount };
  }

  /** GET /outbox: the simulated emails sent to the caller, newest first. */
  async outbox(userId: string) {
    const list = await this.outboxModel.find({ toUserId: userId }).sort({ createdAt: -1, _id: -1 });
    return list.map((e) => e.toJSON());
  }
}

function present(n: { toJSON(): any; readAt?: Date }): NotificationView {
  const json = n.toJSON();
  return { ...json, userId: String(json.userId), read: !!n.readAt };
}
