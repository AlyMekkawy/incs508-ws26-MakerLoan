import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model, mongo, Types } from 'mongoose';
import { Item, SafetyTraining, SafetyTrainingDoc, User } from '../database/schemas';
import type { AuthUser } from '../auth/auth.service';

export interface RecordTrainingBody {
  universityId?: string;
  itemId?: string;
}

export interface SafetyQuery {
  universityId?: string;
  itemId?: string;
}

@Injectable()
export class SafetyService {
  constructor(
    @InjectModel(SafetyTraining.name) private trainings: Model<SafetyTraining>,
    @InjectModel(User.name) private users: Model<User>,
    @InjectModel(Item.name) private items: Model<Item>,
  ) {}

  /**
   * R15 / internal service: checks if user has recorded safety training for the specific item.
   * Rule: a recorded training counts only for the item it was recorded for.
   */
  async hasTraining(
    userId: string | Types.ObjectId,
    itemId: string | Types.ObjectId,
  ): Promise<boolean> {
    const uId =
      typeof userId === 'string'
        ? isValidObjectId(userId)
          ? new Types.ObjectId(userId)
          : null
        : userId;
    const iId =
      typeof itemId === 'string'
        ? isValidObjectId(itemId)
          ? new Types.ObjectId(itemId)
          : null
        : itemId;
    if (!uId || !iId) return false;
    const exists = await this.trainings.exists({ userId: uId, itemId: iId });
    return !!exists;
  }

  /**
   * R14 / SRS 3.1: Safety Officer looks up a user by university ID before recording training.
   */
  async lookupUser(universityId?: unknown) {
    if (typeof universityId !== 'string' || !universityId.trim()) {
      throw new BadRequestException('universityId is required.');
    }
    const id = universityId.trim().toUpperCase();
    const user = await this.users.findOne({ universityId: id });
    if (!user) {
      throw new NotFoundException(`No user with university ID ${id}.`);
    }
    return {
      id: user.id,
      universityId: user.universityId,
      idType: user.idType,
      name: user.name,
      role: user.role,
    };
  }

  /**
   * R14: Safety Officer records a user's completed safety training for an item.
   * Records who recorded it and when.
   */
  async recordTraining(body: RecordTrainingBody, officer: AuthUser) {
    const universityId =
      typeof body?.universityId === 'string' ? body.universityId.trim().toUpperCase() : '';
    if (!universityId) {
      throw new BadRequestException('universityId is required.');
    }
    const user = await this.users.findOne({ universityId });
    if (!user) {
      throw new NotFoundException(`No user with university ID ${universityId}.`);
    }

    if (typeof body?.itemId !== 'string' || !isValidObjectId(body.itemId)) {
      throw new BadRequestException('itemId is required and must be a valid ID.');
    }
    const item = await this.items.findById(body.itemId);
    if (!item) {
      throw new NotFoundException(`Item ${body.itemId} not found.`);
    }

    try {
      const record = await this.trainings.create({
        userId: user._id,
        itemId: item._id,
        recordedById: new Types.ObjectId(officer.id),
        recordedAt: new Date(),
      });
      return (await this.present([record]))[0];
    } catch (error) {
      if (error instanceof mongo.MongoServerError && error.code === 11000) {
        throw new ConflictException('Safety training already recorded for this user and item.');
      }
      throw error;
    }
  }

  /**
   * GET /safety-trainings?universityId=&itemId=
   */
  async list(query: SafetyQuery) {
    const filter: Record<string, unknown> = {};
    if (query?.universityId !== undefined) {
      if (typeof query.universityId !== 'string') {
        throw new BadRequestException('universityId must be a string.');
      }
      const trimmed = query.universityId.trim().toUpperCase();
      if (trimmed) {
        const user = await this.users.findOne({ universityId: trimmed });
        if (!user) return [];
        filter.userId = user._id;
      }
    }
    if (query?.itemId !== undefined) {
      if (typeof query.itemId !== 'string') {
        throw new BadRequestException('itemId must be a string.');
      }
      if (query.itemId.trim()) {
        if (!isValidObjectId(query.itemId)) {
          throw new BadRequestException('Invalid itemId.');
        }
        filter.itemId = new Types.ObjectId(query.itemId);
      }
    }

    const records = await this.trainings.find(filter).sort({ recordedAt: -1 });
    return this.present(records);
  }

  private async present(records: SafetyTrainingDoc[]) {
    if (!records.length) return [];
    const userIds = [...new Set(records.map((r) => String(r.userId)))];
    const itemIds = [...new Set(records.map((r) => String(r.itemId)))];
    const officerIds = [...new Set(records.map((r) => String(r.recordedById)))];

    const [users, items, officers] = await Promise.all([
      this.users.find({ _id: { $in: userIds } }, 'name universityId'),
      this.items.find({ _id: { $in: itemIds } }, 'name requiresSafetyBriefing category'),
      this.users.find({ _id: { $in: officerIds } }, 'name universityId'),
    ]);

    const userMap = new Map(users.map((u) => [String(u._id), u]));
    const itemMap = new Map(items.map((i) => [String(i._id), i]));
    const officerMap = new Map(officers.map((o) => [String(o._id), o]));

    return records.map((r) => {
      const u = userMap.get(String(r.userId));
      const it = itemMap.get(String(r.itemId));
      const off = officerMap.get(String(r.recordedById));
      return {
        id: String(r._id),
        userId: String(r.userId),
        universityId: u?.universityId,
        userName: u?.name,
        itemId: String(r.itemId),
        itemName: it?.name,
        requiresSafetyBriefing: it?.requiresSafetyBriefing,
        recordedById: String(r.recordedById),
        recordedByName: off?.name,
        recordedByUniversityId: off?.universityId,
        recordedAt: r.recordedAt,
      };
    });
  }
}
