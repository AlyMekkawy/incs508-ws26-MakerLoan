import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Types } from 'mongoose';
import { ItemStatus, LoanStatus, RequestStatus, Role } from '../database/enums';
import { LoansService } from './loans.service';

describe('LoansService (R05, SRS 5.2/5.5 unit)', () => {
  let loanModel: any;
  let userModel: any;
  let itemModel: any;
  let reqModel: any;
  let itemsService: any;
  let clock: any;
  let safety: any;
  let fines: any;
  let service: LoansService;

  const desk = { id: new Types.ObjectId().toString(), universityId: 'T2001', role: Role.LOAN_DESK };
  const borrowerId = new Types.ObjectId();
  const itemId = new Types.ObjectId();

  beforeEach(() => {
    loanModel = { create: jest.fn(), findOneAndUpdate: jest.fn(), find: jest.fn() };
    userModel = { findOne: jest.fn() };
    itemModel = { find: jest.fn().mockResolvedValue([{ _id: itemId, name: 'Drill' }]) };
    reqModel = { findOne: jest.fn(), updateOne: jest.fn().mockResolvedValue({ modifiedCount: 1 }) };
    itemsService = { findDoc: jest.fn(), setStatus: jest.fn() };
    clock = { now: jest.fn(() => new Date('2026-11-29T12:00:00Z')) };
    safety = { hasTraining: jest.fn() };
    fines = { onReturn: jest.fn(), assertCanBorrow: jest.fn().mockResolvedValue(undefined) };
    service = new LoansService(
      loanModel,
      userModel,
      itemModel,
      reqModel,
      itemsService,
      clock,
      safety,
      fines,
    );
  });

  it('rejects missing/non-string fields and unknown borrowers', async () => {
    await expect(service.checkout({}, desk)).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.checkout({ borrowerUniversityId: { $ne: '' } as any, itemId: '1' }, desk),
    ).rejects.toBeInstanceOf(BadRequestException);

    userModel.findOne.mockResolvedValue(null);
    await expect(
      service.checkout({ borrowerUniversityId: 'S999', itemId: itemId.toString() }, desk),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('rejects checkout with 403 when item requires safety training and borrower lacks it', async () => {
    userModel.findOne.mockResolvedValue({ _id: borrowerId, universityId: 'S1001' });
    itemsService.findDoc.mockResolvedValue({
      _id: itemId,
      id: itemId.toString(),
      name: 'Cordless Drill',
      status: ItemStatus.AVAILABLE,
      requiresSafetyBriefing: true,
      maxBorrowDays: 3,
    });
    safety.hasTraining.mockResolvedValue(false);

    await expect(
      service.checkout({ borrowerUniversityId: 'S1001', itemId: itemId.toString() }, desk),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(itemsService.setStatus).not.toHaveBeenCalled();
  });

  it('rejects RESERVED item when borrower has no APPROVED request', async () => {
    userModel.findOne.mockResolvedValue({ _id: borrowerId, universityId: 'S1001' });
    itemsService.findDoc.mockResolvedValue({
      _id: itemId,
      id: itemId.toString(),
      name: 'Tripod',
      status: ItemStatus.RESERVED,
      requiresSafetyBriefing: false,
      maxBorrowDays: 5,
    });
    reqModel.findOne.mockResolvedValue(null);

    await expect(
      service.checkout({ borrowerUniversityId: 'S1001', itemId: itemId.toString() }, desk),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('R12: rejects checkout with 403 for a borrower with an unpaid fine, before anything changes', async () => {
    userModel.findOne.mockResolvedValue({ _id: borrowerId, universityId: 'S1002' });
    itemsService.findDoc.mockResolvedValue({
      _id: itemId,
      id: itemId.toString(),
      name: 'Tripod',
      status: ItemStatus.AVAILABLE,
      requiresSafetyBriefing: false,
      maxBorrowDays: 5,
    });
    fines.assertCanBorrow.mockRejectedValue(new ForbiddenException('unpaid overdue fine'));

    await expect(
      service.checkout({ borrowerUniversityId: 's1002', itemId: itemId.toString() }, desk),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(fines.assertCanBorrow).toHaveBeenCalledWith(borrowerId, 'S1002');
    expect(itemsService.setStatus).not.toHaveBeenCalled();
    expect(loanModel.create).not.toHaveBeenCalled();
  });

  it('releases a fine-blocked borrower reservation instead of leaving the item RESERVED', async () => {
    const reqDoc = {
      _id: new Types.ObjectId(),
      startDate: new Date('2026-11-29T00:00:00Z'),
      endDate: new Date('2026-12-02T00:00:00Z'),
    };
    const released = { _id: itemId, status: ItemStatus.AVAILABLE };
    userModel.findOne.mockResolvedValue({ _id: borrowerId, universityId: 'S1001' });
    itemsService.findDoc.mockResolvedValue({
      _id: itemId,
      id: itemId.toString(),
      name: 'Jigsaw',
      status: ItemStatus.RESERVED,
      requiresSafetyBriefing: false,
      maxBorrowDays: 3,
    });
    itemsService.changes = { next: jest.fn() };
    itemModel.findOneAndUpdate = jest.fn().mockResolvedValue(released);
    reqModel.findOne.mockResolvedValue(reqDoc);
    fines.assertCanBorrow.mockRejectedValue(new ForbiddenException('unpaid overdue fine'));

    await expect(
      service.checkout({ borrowerUniversityId: 's1001', itemId: itemId.toString() }, desk),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(reqModel.updateOne).toHaveBeenCalledWith(
      { _id: reqDoc._id, status: RequestStatus.APPROVED },
      { status: RequestStatus.EXPIRED },
    );
    expect(itemModel.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: itemId, status: ItemStatus.RESERVED },
      { status: ItemStatus.AVAILABLE },
      { new: true },
    );
    expect(itemsService.changes.next).toHaveBeenCalledWith(released);
    expect(loanModel.create).not.toHaveBeenCalled();
  });

  it('creates loan with request endDate and fulfills APPROVED request', async () => {
    const endDate = new Date('2026-12-02T00:00:00Z');
    const reqDoc = { _id: new Types.ObjectId(), endDate, updateOne: jest.fn() };
    userModel.findOne.mockResolvedValue({ _id: borrowerId, universityId: 'S1001' });
    itemsService.findDoc.mockResolvedValue({
      _id: itemId,
      id: itemId.toString(),
      name: 'Drill',
      status: ItemStatus.RESERVED,
      requiresSafetyBriefing: true,
      maxBorrowDays: 3,
    });
    safety.hasTraining.mockResolvedValue(true);
    reqModel.findOne.mockResolvedValue(reqDoc);
    loanModel.create.mockImplementation(async (doc: any) => ({
      ...doc,
      toJSON: () => ({ id: 'l1', ...doc }),
    }));

    const out = await service.checkout(
      { borrowerUniversityId: 's1001', itemId: itemId.toString() },
      desk,
    );
    expect(itemsService.setStatus).toHaveBeenCalledWith(itemId.toString(), ItemStatus.BORROWED, [
      ItemStatus.RESERVED,
    ]);
    expect(reqModel.updateOne).toHaveBeenCalledWith(
      { _id: reqDoc._id, status: RequestStatus.APPROVED },
      { status: RequestStatus.FULFILLED },
    );
    expect(out.dueAt).toEqual(endDate);
  });

  it('return sets item AVAILABLE and triggers fines.onReturn when overdue', async () => {
    const loanDoc: any = {
      _id: new Types.ObjectId(),
      itemId,
      status: LoanStatus.RETURNED,
      dueAt: new Date('2026-11-28T12:00:00Z'),
      save: jest.fn(),
      toJSON: function () {
        return { id: String(this._id), itemId: this.itemId, status: this.status };
      },
    };
    loanModel.findOneAndUpdate.mockResolvedValue(loanDoc);

    const out = await service.return(String(loanDoc._id));
    expect(loanModel.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: String(loanDoc._id), status: { $in: [LoanStatus.ACTIVE, LoanStatus.OVERDUE] } },
      { status: LoanStatus.RETURNED, returnedAt: clock.now() },
      { new: true },
    );
    expect(itemsService.setStatus).toHaveBeenCalledWith(String(itemId), ItemStatus.AVAILABLE, [
      ItemStatus.BORROWED,
    ]);
    expect(fines.onReturn).toHaveBeenCalledWith(loanDoc);
    expect(out.status).toBe(LoanStatus.RETURNED);
  });
});

/* REVIEW (R05, R12 unit): adequate. Added: a fine-blocked borrower gets 403 before any item or
   loan change (the R12 check-out rule added in this PR), and a blocked pickup releases the reservation.
   Changed: 2 tests added. Passes. */
