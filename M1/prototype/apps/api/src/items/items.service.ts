import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model } from 'mongoose';
import { Subject } from 'rxjs';
import { BorrowRequest, Item, ItemDoc } from '../database/schemas';
import { ItemStatus, RequestStatus, Role } from '../database/enums';
import { ClockService } from '../clock/clock.service';

export interface ItemQuery {
  q?: string;
  category?: string;
  status?: string;
}

/** Only Safety Officers and IT Admins may see an item's GPS location. */
export const canSeeGps = (role?: Role) => role === Role.SAFETY_OFFICER || role === Role.IT_ADMIN;

@Injectable()
export class ItemsService {
  /** R09: every saved item change, for the live detail-page stream. */
  readonly changes = new Subject<ItemDoc>();

  constructor(
    @InjectModel(Item.name) private items: Model<Item>,
    @InjectModel(BorrowRequest.name) private requests: Model<BorrowRequest>,
    private clock: ClockService,
  ) {}

  async releaseExpiredReservations(itemId?: string) {
    const filter = {
      status: RequestStatus.APPROVED,
      endDate: { $lte: this.clock.now() },
      ...(itemId && { itemId }),
    };
    let expired;
    while (
      (expired = await this.requests.findOneAndUpdate(filter, { status: RequestStatus.EXPIRED }))
    ) {
      const released = await this.items.findOneAndUpdate(
        { _id: expired.itemId, status: ItemStatus.RESERVED },
        { status: ItemStatus.AVAILABLE },
        { new: true },
      );
      if (released) this.changes.next(released);
    }
  }

  async list(query: ItemQuery, role?: Role) {
    const filter: Record<string, unknown> = {};
    if (query?.q !== undefined) {
      if (typeof query.q !== 'string') throw new BadRequestException('q must be a string.');
      const q = query.q.trim();
      if (q) filter.name = { $regex: escapeRegex(q), $options: 'i' };
    }
    if (query?.category !== undefined) {
      if (typeof query.category !== 'string') {
        throw new BadRequestException('category must be a string.');
      }
      const cat = query.category.trim();
      if (cat) filter.category = cat;
    }
    if (query?.status !== undefined) {
      if (typeof query.status !== 'string') {
        throw new BadRequestException('status must be a string.');
      }
      const st = query.status.trim();
      if (st) filter.status = assertStatus(st);
    }
    await this.releaseExpiredReservations();
    const docs = await this.items.find(filter).sort({ category: 1, name: 1 });
    return docs.map((d) => this.view(d, role));
  }

  async get(id: string, role?: Role) {
    return this.view(await this.findDoc(id), role);
  }

  async categories(): Promise<string[]> {
    return (await this.items.distinct('category')).sort();
  }

  /**
   * The only way any module changes an item's status, so updatedAt stays correct.
   * Pass `from` to change it atomically only if the current status is one of those (else 409).
   */
  async setStatus(itemId: string, status: ItemStatus, from?: ItemStatus[]) {
    await this.findDoc(itemId); // 404 for unknown ids
    const filter: Record<string, unknown> = { _id: itemId };
    if (from) filter.status = { $in: from };
    // updatedAt set explicitly so it bumps even if status is unchanged
    const doc = await this.items.findOneAndUpdate(
      filter,
      { status: assertStatus(status), updatedAt: new Date() },
      { new: true, timestamps: false },
    );
    if (!doc) throw new ConflictException(`Item is not ${from!.join(' or ')}.`);
    this.changes.next(doc);
    return doc;
  }

  async findDoc(id: string): Promise<ItemDoc> {
    if (isValidObjectId(id)) await this.releaseExpiredReservations(id);
    const doc = isValidObjectId(id) ? await this.items.findById(id) : null;
    if (!doc) throw new NotFoundException(`Item ${id} not found.`);
    return doc;
  }

  view(doc: ItemDoc, role?: Role) {
    const json = doc.toJSON() as any;
    delete json.takeHome; // Pre-B03-removal documents can still contain this field.
    if (!canSeeGps(role)) {
      delete json.gpsLat;
      delete json.gpsLng;
    }
    return json;
  }
}

function assertStatus(status: string): ItemStatus {
  if (!(Object.values(ItemStatus) as string[]).includes(status)) {
    throw new BadRequestException(`status must be one of ${Object.values(ItemStatus).join(', ')}.`);
  }
  return status as ItemStatus;
}

function escapeRegex(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
