import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import { ItemStatus, Role } from '../database/enums';
import { canSeeCosts, canSeeGps, ItemsService } from './items.service';

describe('ItemsService (R06, R03 GPS unit)', () => {
  let itemModel: any;
  let service: ItemsService;

  beforeEach(() => {
    itemModel = {
      find: jest.fn(),
      findById: jest.fn(),
      findOneAndUpdate: jest.fn(),
      distinct: jest.fn(),
    };
    service = new ItemsService(
      itemModel,
      { findOneAndUpdate: jest.fn() } as any,
      {
        now: () => new Date(),
      } as any,
    );
  });

  it('canSeeGps permits only IT_ADMIN', () => {
    expect(canSeeGps(undefined)).toBe(false);
    expect(canSeeGps(Role.STUDENT)).toBe(false);
    expect(canSeeGps(Role.LOAN_DESK)).toBe(false);
    expect(canSeeGps(Role.FINANCE_OFFICER)).toBe(false);
    expect(canSeeGps(Role.IT_ADMIN)).toBe(true);
  });

  it('view strips gpsLat and gpsLng for every role except IT_ADMIN', () => {
    const doc = {
      toJSON: () => ({
        id: '1',
        name: 'Drill',
        status: ItemStatus.AVAILABLE,
        gpsLat: 30.04,
        gpsLng: 31.23,
      }),
    } as any;

    expect(service.view(doc, Role.STUDENT)).not.toHaveProperty('gpsLat');
    expect(service.view(doc, Role.LOAN_DESK)).not.toHaveProperty('gpsLng');
    expect(service.view(doc, Role.IT_ADMIN)).toMatchObject({ gpsLat: 30.04, gpsLng: 31.23 });
  });

  it('list escapes regex metacharacters and rejects non-string query fields', async () => {
    const sort = jest.fn().mockResolvedValue([]);
    itemModel.find.mockReturnValue({ sort });

    await service.list({ q: 'a+b(c)' });
    expect(itemModel.find).toHaveBeenCalledWith({
      name: { $regex: 'a\\+b\\(c\\)', $options: 'i' },
    });

    await expect(service.list({ q: ['x'] as any })).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.list({ category: { $ne: '' } as any })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(service.list({ status: 'LOST' })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('setStatus throws 404 for unknown item, 409 on atomic mismatch, and emits change', async () => {
    const validId = new Types.ObjectId().toString();
    // 'bad' is not a valid ObjectId so findDoc short-circuits without calling findById;
    // no mockResolvedValueOnce needed here.
    await expect(service.setStatus('bad', ItemStatus.BORROWED)).rejects.toBeInstanceOf(
      NotFoundException,
    );

    // Conflict case: findDoc succeeds (findById returns a doc), but findOneAndUpdate
    // returns null because the atomic status guard fails → ConflictException.
    itemModel.findById.mockResolvedValue({ _id: validId, id: validId });
    itemModel.findOneAndUpdate.mockResolvedValueOnce(null);
    await expect(
      service.setStatus(validId, ItemStatus.BORROWED, [ItemStatus.AVAILABLE]),
    ).rejects.toBeInstanceOf(ConflictException);

    // Emit case: findDoc succeeds again (mockResolvedValue is persistent),
    // findOneAndUpdate returns the updated doc → change is emitted.
    const emitted: any[] = [];
    service.changes.subscribe((d) => emitted.push(d));
    const updatedDoc = { id: validId, status: ItemStatus.BORROWED };
    itemModel.findOneAndUpdate.mockResolvedValueOnce(updatedDoc);
    await service.setStatus(validId, ItemStatus.BORROWED, [ItemStatus.AVAILABLE]);
    expect(emitted).toEqual([updatedDoc]);
  });
});

/* REVIEW (R06, GPS unit): adequate. No changes. Passes. */

describe('ItemsService costs (R16)', () => {
  const now = new Date('2026-11-29T12:00:00Z');
  let itemModel: any;
  let service: ItemsService;
  const doc = (extra = {}) => ({ toJSON: () => ({ id: '1', name: 'CNC', ...extra }) }) as any;

  beforeEach(() => {
    itemModel = { findById: jest.fn().mockResolvedValue(doc()), findByIdAndUpdate: jest.fn() };
    service = new ItemsService(
      itemModel,
      { findOneAndUpdate: jest.fn().mockResolvedValue(null) } as any,
      { now: () => now } as any,
    );
  });

  it('canSeeCosts permits only FINANCE_OFFICER and IT_ADMIN', () => {
    expect(canSeeCosts(undefined)).toBe(false);
    expect(canSeeCosts(Role.STUDENT)).toBe(false);
    expect(canSeeCosts(Role.LOAN_DESK)).toBe(false);
    expect(canSeeCosts(Role.FINANCE_OFFICER)).toBe(true);
    expect(canSeeCosts(Role.IT_ADMIN)).toBe(true);
  });

  it('view strips the costs for other roles and formats the purchase date for Finance', () => {
    const costed = doc({
      purchaseCostEgp: 10,
      purchaseDate: new Date('2025-09-01T00:00:00Z'),
      replacementCostEgp: 12,
    });
    expect(service.view(costed, Role.STUDENT)).toEqual({ id: '1', name: 'CNC' });
    expect(service.view(costed, Role.FINANCE_OFFICER)).toMatchObject({
      purchaseCostEgp: 10,
      purchaseDate: '2025-09-01',
      replacementCostEgp: 12,
    });
  });

  it.each([
    ['empty body', {}],
    ['negative cost', { purchaseCostEgp: -1 }],
    ['string cost', { replacementCostEgp: '5' }],
    ['NaN cost', { purchaseCostEgp: NaN }],
    ['bad date', { purchaseDate: '2025-02-30' }],
    ['future date', { purchaseDate: '2026-11-30' }],
  ])('updateCosts rejects %s without touching the item', async (_name, body) => {
    await expect(service.updateCosts('1', body, Role.FINANCE_OFFICER)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(itemModel.findByIdAndUpdate).not.toHaveBeenCalled();
  });

  it('updateCosts writes only the supplied fields', async () => {
    const id = '507f1f77bcf86cd799439011';
    itemModel.findById.mockResolvedValue(doc());
    itemModel.findByIdAndUpdate.mockResolvedValue(doc({ replacementCostEgp: 9 }));
    await service.updateCosts(id, { replacementCostEgp: 9 }, Role.FINANCE_OFFICER);
    expect(itemModel.findByIdAndUpdate).toHaveBeenCalledWith(
      id,
      { replacementCostEgp: 9 },
      { new: true },
    );
  });
});
