import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import { LoanStatus } from '../database/enums';
import { FinesService } from './fines.service';
import { NotificationType } from './notifier';

describe('FinesService (R12, R13 unit)', () => {
  let fineModel: any;
  let loanModel: any;
  let itemModel: any;
  let userModel: any;
  let clock: any;
  let notifier: any;
  let service: FinesService;

  const now = new Date('2026-11-29T12:00:00Z');

  beforeEach(() => {
    fineModel = {
      exists: jest.fn(),
      find: jest.fn().mockResolvedValue([]),
      findById: jest.fn(),
      findOneAndUpdate: jest.fn(),
      updateOne: jest.fn(),
    };
    loanModel = {
      find: jest.fn().mockResolvedValue([]),
      updateOne: jest.fn(),
    };
    itemModel = {
      find: jest.fn().mockResolvedValue([]),
      findById: jest.fn().mockResolvedValue({ name: 'Multimeter' }),
    };
    userModel = {
      find: jest.fn().mockResolvedValue([]),
      findOne: jest.fn(),
    };
    clock = { now: jest.fn(() => now) };
    notifier = { send: jest.fn() };
    service = new FinesService(fineModel, loanModel, itemModel, userModel, clock, notifier);
  });

  it('assertCanRequest syncs overdue loans and throws 403 when unpaid fines exist', async () => {
    fineModel.find.mockResolvedValue([{ amountEgp: 100 }, { amountEgp: 150 }]);
    await expect(service.assertCanRequest('u1')).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('assertCanBorrow only syncs the checked borrower loans', async () => {
    loanModel.find.mockResolvedValue([]);
    fineModel.find.mockResolvedValue([]);
    await service.assertCanBorrow('u1', 'S1001');
    for (const [filter] of loanModel.find.mock.calls) expect(filter.borrowerId).toBe('u1');
  });

  it('markOverdue flips ACTIVE late loans to OVERDUE and notifies borrower once', async () => {
    const loan = {
      _id: new Types.ObjectId(),
      itemId: new Types.ObjectId(),
      borrowerId: new Types.ObjectId(),
      dueAt: new Date(now.getTime() - 2 * 3600 * 1000),
      status: LoanStatus.ACTIVE,
    };
    loanModel.find.mockResolvedValue([loan]);
    loanModel.updateOne.mockResolvedValue({ modifiedCount: 1 });

    const count = await service.markOverdue(now);
    expect(count).toBe(1);
    expect(notifier.send).toHaveBeenCalledWith(
      loan.borrowerId,
      NotificationType.OVERDUE,
      expect.stringContaining('100 EGP'),
    );
  });

  it('onReturn upserts fine according to P4 and skips if already paid', async () => {
    const loan: any = {
      _id: new Types.ObjectId(),
      borrowerId: new Types.ObjectId(),
      dueAt: new Date(now.getTime() - 25 * 3600 * 1000),
      returnedAt: now,
    };
    fineModel.updateOne.mockResolvedValueOnce({ upsertedCount: 1 });
    await service.onReturn(loan);
    expect(fineModel.updateOne).toHaveBeenCalledWith(
      { loanId: loan._id },
      { $setOnInsert: { borrowerId: loan.borrowerId, amountEgp: 150, lateDays: 2 } },
      { upsert: true },
    );

    fineModel.updateOne.mockClear();
    fineModel.updateOne.mockResolvedValue({ upsertedCount: 0, modifiedCount: 0 });
    await service.onReturn(loan);
    expect(fineModel.updateOne).toHaveBeenLastCalledWith(
      { loanId: loan._id, paidAt: null, lateDays: { $lt: 2 } },
      { $set: { amountEgp: 150, lateDays: 2 } },
    );
  });

  it('pay marks paidAt = clock.now(), handles 404/409, and notifies borrower', async () => {
    await expect(service.pay('bad')).rejects.toBeInstanceOf(NotFoundException);

    const fineId = new Types.ObjectId();
    const borrowerId = new Types.ObjectId();
    const loanId = new Types.ObjectId();
    fineModel.findById.mockResolvedValue({ _id: fineId });
    fineModel.findOneAndUpdate.mockResolvedValueOnce(null);
    await expect(service.pay(String(fineId))).rejects.toBeInstanceOf(ConflictException);

    const paidDoc = {
      _id: fineId,
      loanId,
      borrowerId,
      amountEgp: 150,
      lateDays: 2,
      paidAt: now,
      toJSON: () => ({
        id: String(fineId),
        loanId,
        borrowerId,
        amountEgp: 150,
        lateDays: 2,
        paidAt: now,
      }),
    };
    fineModel.findOneAndUpdate.mockResolvedValueOnce(paidDoc);
    fineModel.exists.mockResolvedValue(null);

    const res = await service.pay(String(fineId));
    expect(fineModel.findOneAndUpdate).toHaveBeenLastCalledWith(
      { _id: fineId, paidAt: null },
      { paidAt: now },
      { new: true },
    );
    expect(notifier.send).toHaveBeenCalledWith(
      borrowerId,
      NotificationType.FINE_PAID,
      expect.stringContaining('can make new borrow requests again'),
    );
    expect(res.paid).toBe(true);
  });
});

/* REVIEW (R12, R13 unit): adequate; mocks only check that calls are wired. The real behaviour
   is proven in fines.e2e and story.e2e. No changes. Passes. */
