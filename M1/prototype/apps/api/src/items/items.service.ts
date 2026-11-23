import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model } from 'mongoose';
import { Subject } from 'rxjs';
import { Item, ItemDoc } from '../database/schemas';
import { ItemStatus, Role } from '../database/enums';

export interface ItemQuery {
  q?: string;
  category?: string;
  status?: string;
}

const EDITABLE = [
  'name',
  'category',
  'requiresSafetyBriefing',
  'maxBorrowDays',
  'takeHome',
  'gpsLat',
  'gpsLng',
] as const;

/** Only Safety Officers and IT Admins may see an item's GPS location (permission table). */
export const canSeeGps = (role?: Role) => role === Role.SAFETY_OFFICER || role === Role.IT_ADMIN;

@Injectable()
export class ItemsService {
  /** R09: every saved item change, for the live detail-page stream. */
  readonly changes = new Subject<ItemDoc>();

  constructor(@InjectModel(Item.name) private items: Model<Item>) {}

  async list(query: ItemQuery, role?: Role) {
    const filter: Record<string, unknown> = {};
    if (query.q) filter.name = { $regex: escapeRegex(query.q), $options: 'i' };
    if (query.category) filter.category = query.category;
    if (query.status) filter.status = assertStatus(query.status);
    const docs = await this.items.find(filter).sort({ category: 1, name: 1 });
    return docs.map((d) => this.view(d, role));
  }

  async get(id: string, role?: Role) {
    return this.view(await this.findDoc(id), role);
  }

  async categories(): Promise<string[]> {
    return (await this.items.distinct('category')).sort();
  }

  async create(body: Record<string, unknown>) {
    try {
      return this.view(await this.items.create(pickEditable(body)), Role.IT_ADMIN);
    } catch (e) {
      throw asBadRequest(e);
    }
  }

  async update(id: string, body: Record<string, unknown>) {
    const doc = await this.findDoc(id);
    doc.set(pickEditable(body));
    try {
      const saved = await doc.save();
      this.changes.next(saved);
      return this.view(saved, Role.IT_ADMIN);
    } catch (e) {
      throw asBadRequest(e);
    }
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
    const doc = isValidObjectId(id) ? await this.items.findById(id) : null;
    if (!doc) throw new NotFoundException(`Item ${id} not found.`);
    return doc;
  }

  view(doc: ItemDoc, role?: Role) {
    const json = doc.toJSON() as any;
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

function pickEditable(body: Record<string, unknown>) {
  return Object.fromEntries(
    EDITABLE.filter((k) => body?.[k] !== undefined).map((k) => [k, body[k]]),
  );
}

function asBadRequest(e: any) {
  return e?.name === 'ValidationError' || e?.name === 'CastError'
    ? new BadRequestException(e.message)
    : e;
}

function escapeRegex(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
