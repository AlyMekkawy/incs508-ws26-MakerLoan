import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { mongo, Types } from 'mongoose';
import { IdType, Role } from '../database/enums';
import { SafetyService } from './safety.service';

describe('SafetyService (R14, R15 unit)', () => {
  let service: SafetyService;
  let mockTrainingsModel: any;
  let mockUsersModel: any;
  let mockItemsModel: any;

  beforeEach(() => {
    mockTrainingsModel = {
      exists: jest.fn(),
      findOne: jest.fn(),
      create: jest.fn(),
      find: jest.fn(),
    };
    mockUsersModel = {
      findOne: jest.fn(),
      find: jest.fn(),
      findById: jest.fn(),
    };
    mockItemsModel = {
      findById: jest.fn(),
      find: jest.fn(),
    };
    service = new SafetyService(mockTrainingsModel, mockUsersModel, mockItemsModel);
  });

  const userId = new Types.ObjectId();
  const itemId = new Types.ObjectId();
  const otherItemId = new Types.ObjectId();

  it('hasTraining returns true when a training record exists for (user, item)', async () => {
    mockTrainingsModel.exists.mockResolvedValue({ _id: new Types.ObjectId() });
    const result = await service.hasTraining(userId, itemId);
    expect(result).toBe(true);
    expect(mockTrainingsModel.exists).toHaveBeenCalledWith({ userId, itemId });
  });

  it('hasTraining returns false when no training record exists', async () => {
    mockTrainingsModel.exists.mockResolvedValue(null);
    expect(await service.hasTraining(userId, itemId)).toBe(false);
  });

  it('rule: training on one item does not count for another item', async () => {
    mockTrainingsModel.exists.mockImplementation((filter: any) => {
      if (filter.itemId.equals(itemId)) return Promise.resolve({ _id: new Types.ObjectId() });
      return Promise.resolve(null);
    });

    expect(await service.hasTraining(userId, itemId)).toBe(true);
    expect(await service.hasTraining(userId, otherItemId)).toBe(false);
  });

  it('hasTraining returns false for invalid IDs', async () => {
    expect(await service.hasTraining('invalid-id', itemId)).toBe(false);
    expect(await service.hasTraining(userId, 'invalid-id')).toBe(false);
  });

  it('lookupUser normalizes universityId, returns public fields, and validates/404s cleanly', async () => {
    await expect(service.lookupUser('')).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.lookupUser({ $ne: '' })).rejects.toBeInstanceOf(BadRequestException);

    mockUsersModel.findOne.mockResolvedValueOnce(null);
    await expect(service.lookupUser('s999')).rejects.toBeInstanceOf(NotFoundException);

    mockUsersModel.findOne.mockResolvedValueOnce({
      id: 'u1',
      universityId: 'S1001',
      idType: IdType.STUDENT_ID,
      name: 'Sara',
      role: Role.STUDENT,
      passwordHash: 'secret',
    });
    const out = await service.lookupUser(' s1001 ');
    expect(out).toEqual({
      id: 'u1',
      universityId: 'S1001',
      idType: IdType.STUDENT_ID,
      name: 'Sara',
      role: Role.STUDENT,
    });
    expect((out as any).passwordHash).toBeUndefined();
  });

  it('recordTraining rejects duplicates (409) and invalid inputs (400/404)', async () => {
    await expect(
      service.recordTraining(
        { universityId: '', itemId: String(itemId) },
        {
          id: String(new Types.ObjectId()),
          universityId: 'T2002',
          role: Role.SAFETY_OFFICER,
        },
      ),
    ).rejects.toBeInstanceOf(BadRequestException);

    mockUsersModel.findOne.mockResolvedValue({ _id: userId, universityId: 'S1001', name: 'Sara' });
    mockItemsModel.findById.mockResolvedValue({
      _id: itemId,
      name: 'Laser Cutter',
      requiresSafetyBriefing: true,
    });
    mockTrainingsModel.create.mockRejectedValue(new mongo.MongoServerError({ code: 11000 }));

    await expect(
      service.recordTraining(
        { universityId: 's1001', itemId: String(itemId) },
        { id: String(new Types.ObjectId()), universityId: 'T2002', role: Role.SAFETY_OFFICER },
      ),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});

/* REVIEW (R14, R15 unit): the 'training on one item does not count for another' test is
   circular: its mock implements the rule itself. It is kept, but the real proof is
   requests-safety.e2e (per item and per user). No changes. Passes. */
