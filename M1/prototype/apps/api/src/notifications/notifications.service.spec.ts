import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import { NotificationsService, NotificationType, subjectFor } from './notifications.service';

describe('NotificationsService (R10, R11 unit)', () => {
  let notifModel: any;
  let outboxModel: any;
  let userModel: any;
  let service: NotificationsService;

  beforeEach(() => {
    notifModel = {
      create: jest.fn(),
      find: jest.fn(),
      countDocuments: jest.fn(),
      findOne: jest.fn(),
      updateMany: jest.fn(),
    };
    outboxModel = {
      create: jest.fn(),
      find: jest.fn(),
    };
    userModel = {
      findById: jest.fn().mockResolvedValue({ universityId: 'S1001', email: 's1001@uni.example' }),
    };
    service = new NotificationsService(notifModel, outboxModel, userModel);
  });

  it('subjectFor formats known and custom notification types', () => {
    expect(subjectFor(NotificationType.REQUEST_APPROVED)).toBe('borrow request approved');
    expect(subjectFor(NotificationType.REQUEST_DENIED)).toBe('borrow request denied');
    expect(subjectFor(NotificationType.RETURN_REMINDER)).toBe('return reminder');
    expect(subjectFor(NotificationType.OVERDUE)).toBe('item overdue');
    expect(subjectFor(NotificationType.FINE_PAID)).toBe('fine payment recorded');
    expect(subjectFor('CUSTOM_EVENT')).toBe('custom event');
  });

  it('send creates both in-app notification and simulated outbox email', async () => {
    const uid = new Types.ObjectId();
    notifModel.create.mockResolvedValue({
      toJSON: () => ({ id: 'n1', userId: uid, type: NotificationType.OVERDUE, message: 'Late' }),
    });

    const out = await service.send(uid, NotificationType.OVERDUE, 'Late');
    expect(outboxModel.create).toHaveBeenCalledWith({
      toUserId: String(uid),
      subject: 'MakerLoan: item overdue',
      body: 'Late',
    });
    expect(out).toMatchObject({ id: 'n1', userId: String(uid), read: false });

    await expect(service.send('not-an-id', 'X', 'Y')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('markRead enforces ownership (404 when missing/other user) and updates readAt once', async () => {
    const nid = new Types.ObjectId().toString();
    notifModel.findOne.mockResolvedValueOnce(null);
    await expect(service.markRead('u1', nid)).rejects.toBeInstanceOf(NotFoundException);

    const doc = {
      readAt: undefined as Date | undefined,
      save: jest.fn(),
      toJSON: function () {
        return { id: nid, userId: 'u1', type: 'X', message: 'M', readAt: this.readAt };
      },
    };
    notifModel.findOne.mockResolvedValueOnce(doc);
    const res = await service.markRead('u1', nid);
    expect(doc.save).toHaveBeenCalledTimes(1);
    expect(res.read).toBe(true);
  });
});

/* REVIEW (R10, R11 unit): adequate for send/markRead plumbing. No changes. Passes. */
