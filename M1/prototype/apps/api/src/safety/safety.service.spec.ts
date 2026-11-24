import { SafetyService } from './safety.service';
import { Types } from 'mongoose';

describe('SafetyService.hasTraining (R15 unit)', () => {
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

  it('returns true when a training record exists for (user, item)', async () => {
    mockTrainingsModel.exists.mockResolvedValue({ _id: new Types.ObjectId() });
    const result = await service.hasTraining(userId, itemId);
    expect(result).toBe(true);
    expect(mockTrainingsModel.exists).toHaveBeenCalledWith({
      userId,
      itemId,
    });
  });

  it('returns false when no training record exists', async () => {
    mockTrainingsModel.exists.mockResolvedValue(null);
    const result = await service.hasTraining(userId, itemId);
    expect(result).toBe(false);
  });

  it('rule: training on one item does not count for another item', async () => {
    mockTrainingsModel.exists.mockImplementation((filter: any) => {
      // Training exists ONLY for itemId, not otherItemId
      if (filter.itemId.equals(itemId)) return Promise.resolve({ _id: new Types.ObjectId() });
      return Promise.resolve(null);
    });

    expect(await service.hasTraining(userId, itemId)).toBe(true);
    expect(await service.hasTraining(userId, otherItemId)).toBe(false);
  });

  it('returns false when given invalid or empty IDs', async () => {
    expect(await service.hasTraining('invalid-id', itemId)).toBe(false);
    expect(await service.hasTraining(userId, 'invalid-id')).toBe(false);
  });
});
