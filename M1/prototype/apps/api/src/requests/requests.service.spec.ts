import { ConflictException, ForbiddenException, HttpException } from '@nestjs/common';
import { Types } from 'mongoose';
import { ItemStatus, RequestStatus, Role } from '../database/enums';
import { RequestRejection, RequestsService } from './requests.service';

describe('RequestsService (R02, R08, R10, R12, R15 unit)', () => {
  let reqModel: any;
  let itemModel: any;
  let userModel: any;
  let itemsService: any;
  let clock: any;
  let notifications: any;
  let finesService: any;
  let safetyService: any;
  let service: RequestsService;

  const user = { id: new Types.ObjectId().toString(), universityId: 'S1001', role: Role.STUDENT };
  const desk = { id: new Types.ObjectId().toString(), universityId: 'T2001', role: Role.LOAN_DESK };
  const itemId = new Types.ObjectId();

  beforeEach(() => {
    reqModel = {
      create: jest.fn(),
      find: jest.fn(),
      findById: jest.fn(),
      findOneAndUpdate: jest.fn(),
    };
    itemModel = {
      find: jest
        .fn()
        .mockResolvedValue([{ _id: itemId, name: 'Caliper', status: ItemStatus.AVAILABLE }]),
    };
    userModel = {
      find: jest
        .fn()
        .mockResolvedValue([
          { _id: new Types.ObjectId(user.id), universityId: 'S1001', name: 'Sara' },
        ]),
    };
    itemsService = {
      findDoc: jest.fn().mockResolvedValue({
        _id: itemId,
        id: itemId.toString(),
        name: 'Caliper',
        status: ItemStatus.AVAILABLE,
        maxBorrowDays: 7,
        requiresSafetyBriefing: false,
      }),
      setStatus: jest.fn(),
    };
    clock = { now: jest.fn(() => new Date('2026-11-29T12:00:00Z')) };
    notifications = { send: jest.fn() };
    finesService = { assertCanRequest: jest.fn().mockResolvedValue(undefined) };
    safetyService = { hasTraining: jest.fn().mockResolvedValue(true) };

    service = new RequestsService(
      reqModel,
      itemModel,
      userModel,
      itemsService,
      clock,
      notifications,
      finesService,
      safetyService,
    );
  });

  async function expectCode(promise: Promise<unknown>, code: string) {
    try {
      await promise;
      throw new Error(`Expected rejection with ${code}`);
    } catch (e) {
      expect(e).toBeInstanceOf(HttpException);
      expect((e as HttpException).getResponse()).toMatchObject({ code });
    }
  }

  it('rejects FINE_BLOCKED when FinesService throws ForbiddenException (R12)', async () => {
    finesService.assertCanRequest.mockRejectedValue(new ForbiddenException('Unpaid fine'));
    await expectCode(
      service.create({ itemId: itemId.toString() }, user),
      RequestRejection.FINE_BLOCKED,
    );
  });

  it('rejects impossible calendar dates (2026-02-30) and reversed dates with INVALID_DATES', async () => {
    await expectCode(
      service.create(
        { itemId: itemId.toString(), startDate: '2026-02-30', endDate: '2026-03-01' },
        user,
      ),
      RequestRejection.INVALID_DATES,
    );
    await expectCode(
      service.create(
        { itemId: itemId.toString(), startDate: '2026-12-03', endDate: '2026-12-01' },
        user,
      ),
      RequestRejection.INVALID_DATES,
    );
  });

  it('rejects START_IN_PAST, PERIOD_TOO_LONG, ITEM_UNAVAILABLE, and SAFETY_TRAINING_REQUIRED', async () => {
    await expectCode(
      service.create(
        { itemId: itemId.toString(), startDate: '2026-11-28', endDate: '2026-11-30' },
        user,
      ),
      RequestRejection.START_IN_PAST,
    );
    await expectCode(
      service.create(
        { itemId: itemId.toString(), startDate: '2026-11-29', endDate: '2026-12-07' },
        user,
      ),
      RequestRejection.PERIOD_TOO_LONG,
    );

    itemsService.findDoc.mockResolvedValueOnce({
      _id: itemId,
      id: itemId.toString(),
      name: 'Caliper',
      status: ItemStatus.BORROWED,
      maxBorrowDays: 7,
      requiresSafetyBriefing: false,
    });
    await expectCode(
      service.create(
        { itemId: itemId.toString(), startDate: '2026-11-29', endDate: '2026-12-01' },
        user,
      ),
      RequestRejection.ITEM_UNAVAILABLE,
    );

    itemsService.findDoc.mockResolvedValueOnce({
      _id: itemId,
      id: itemId.toString(),
      name: 'Laser',
      status: ItemStatus.AVAILABLE,
      maxBorrowDays: 1,
      requiresSafetyBriefing: true,
    });
    safetyService.hasTraining.mockResolvedValueOnce(false);
    await expectCode(
      service.create(
        { itemId: itemId.toString(), startDate: '2026-11-29', endDate: '2026-11-30' },
        user,
      ),
      RequestRejection.SAFETY_TRAINING_REQUIRED,
    );
  });

  it('approve rolls back RESERVED status if request was decided concurrently', async () => {
    const reqId = new Types.ObjectId().toString();
    reqModel.findById
      .mockResolvedValueOnce({ _id: reqId, itemId, status: RequestStatus.PENDING })
      .mockResolvedValueOnce({ status: RequestStatus.DENIED });
    reqModel.findOneAndUpdate.mockResolvedValue(null);

    await expect(service.approve(reqId, desk)).rejects.toBeInstanceOf(ConflictException);
    expect(itemsService.setStatus).toHaveBeenNthCalledWith(
      1,
      itemId.toString(),
      ItemStatus.RESERVED,
      [ItemStatus.AVAILABLE],
    );
    expect(itemsService.setStatus).toHaveBeenNthCalledWith(
      2,
      itemId.toString(),
      ItemStatus.AVAILABLE,
      [ItemStatus.RESERVED],
    );
  });
});

/* REVIEW (R08, R12, R15 unit): adequate. Fines and safety are mocked to pass by default, so
   these tests cannot show those rules hold; requests-validation and requests-safety e2e do.
   No changes. Passes. */
