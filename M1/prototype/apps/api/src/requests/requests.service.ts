import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model, Types } from 'mongoose';
import { BorrowRequest, BorrowRequestDoc, Item, User } from '../database/schemas';
import { ItemStatus, RequestStatus } from '../database/enums';
import { ItemsService } from '../items/items.service';
import { ClockService } from '../clock/clock.service';
import { NotificationsService, NotificationType } from '../notifications/notifications.service';
import { FinesService } from '../overdue/fines.service';
import { SafetyService } from '../safety/safety.service';
import type { AuthUser } from '../auth/auth.service';

export interface CreateRequestBody {
  itemId?: string;
  startDate?: string | Date;
  endDate?: string | Date;
}

/** Distinct rejection codes for POST /requests, returned as `code` next to `message`. */
export const RequestRejection = {
  FINE_BLOCKED: 'FINE_BLOCKED',
  INVALID_ITEM: 'INVALID_ITEM',
  ITEM_UNAVAILABLE: 'ITEM_UNAVAILABLE',
  INVALID_DATES: 'INVALID_DATES',
  START_IN_PAST: 'START_IN_PAST',
  PERIOD_TOO_LONG: 'PERIOD_TOO_LONG',
  SAFETY_TRAINING_REQUIRED: 'SAFETY_TRAINING_REQUIRED',
} as const;
export type RequestRejectionCode = (typeof RequestRejection)[keyof typeof RequestRejection];

const DAY_MS = 24 * 60 * 60 * 1000;

function startOfUtcDay(d: Date) {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

/** Throws an HTTP error with body { statusCode, code, message } so UI and tests can tell reasons apart. */
function reject(status: HttpStatus, code: RequestRejectionCode, message: string): never {
  throw new HttpException({ statusCode: status, code, message }, status);
}

export interface DenyRequestBody {
  reason?: string;
}

@Injectable()
export class RequestsService {
  constructor(
    @InjectModel(BorrowRequest.name) private requests: Model<BorrowRequest>,
    @InjectModel(Item.name) private itemModel: Model<Item>,
    @InjectModel(User.name) private userModel: Model<User>,
    private itemsService: ItemsService,
    private clock: ClockService,
    private notifications: NotificationsService,
    private finesService: FinesService,
    private safetyService: SafetyService,
  ) {}

  /**
   * R02, R08, R12, R15: Borrower requests an available item.
   * Every rejection carries a distinct `code` (see RequestRejection) and a plain message:
   * - FINE_BLOCKED: borrower has an unpaid fine (R12).
   * - ITEM_UNAVAILABLE: item is not AVAILABLE (R08).
   * - START_IN_PAST: start date is before today (R08).
   * - PERIOD_TOO_LONG: endDate - startDate > maxBorrowDays (R08).
   * - SAFETY_TRAINING_REQUIRED: item needs a briefing and the user has no training (R15).
   * The requester's university ID is stored on the request (R02).
   */
  async create(body: CreateRequestBody, user: AuthUser) {
    // R12: Fines block check (keeps FinesService's message, adds the code)
    try {
      await this.finesService.assertCanRequest(user.id);
    } catch (e) {
      if (e instanceof ForbiddenException) {
        reject(HttpStatus.FORBIDDEN, RequestRejection.FINE_BLOCKED, e.message);
      }
      throw e;
    }

    if (!body?.itemId || !isValidObjectId(body.itemId)) {
      reject(
        HttpStatus.BAD_REQUEST,
        RequestRejection.INVALID_ITEM,
        'itemId is required and must be a valid ID.',
      );
    }
    const item = await this.itemsService.findDoc(body.itemId);

    // R08: Item must be available
    if (item.status !== ItemStatus.AVAILABLE) {
      reject(
        HttpStatus.CONFLICT,
        RequestRejection.ITEM_UNAVAILABLE,
        `${item.name} is not available (currently ${item.status.toLowerCase()}).`,
      );
    }

    const now = this.clock.now();
    const startDate = body.startDate ? new Date(body.startDate) : now;
    if (isNaN(startDate.getTime())) {
      reject(HttpStatus.BAD_REQUEST, RequestRejection.INVALID_DATES, 'startDate is invalid.');
    }

    const maxMs = item.maxBorrowDays * DAY_MS;
    const endDate = body.endDate ? new Date(body.endDate) : new Date(startDate.getTime() + maxMs);
    if (isNaN(endDate.getTime())) {
      reject(HttpStatus.BAD_REQUEST, RequestRejection.INVALID_DATES, 'endDate is invalid.');
    }
    if (endDate <= startDate) {
      reject(
        HttpStatus.BAD_REQUEST,
        RequestRejection.INVALID_DATES,
        'endDate must be after startDate.',
      );
    }

    // R08: start must not be in the past (a date-only start of "today" is fine)
    if (startDate.getTime() < startOfUtcDay(now).getTime()) {
      reject(
        HttpStatus.BAD_REQUEST,
        RequestRejection.START_IN_PAST,
        'The start date cannot be in the past.',
      );
    }

    // R08: Max borrow period check
    const periodMs = endDate.getTime() - startDate.getTime();
    if (periodMs > maxMs) {
      const days = Math.ceil(periodMs / DAY_MS);
      reject(
        HttpStatus.BAD_REQUEST,
        RequestRejection.PERIOD_TOO_LONG,
        `Requested period of ${days} day(s) exceeds the maximum borrow period of ` +
          `${item.maxBorrowDays} day(s) for ${item.name}.`,
      );
    }

    // R15: Safety compliance check
    if (item.requiresSafetyBriefing) {
      const trained = await this.safetyService.hasTraining(user.id, item.id);
      if (!trained) {
        reject(
          HttpStatus.FORBIDDEN,
          RequestRejection.SAFETY_TRAINING_REQUIRED,
          `Safety briefing required: you have not completed safety training for ${item.name}.`,
        );
      }
    }

    const req = await this.requests.create({
      itemId: item._id,
      userId: new Types.ObjectId(user.id),
      universityId: user.universityId, // R02
      startDate,
      endDate,
      status: RequestStatus.PENDING,
    });

    return (await this.present([req]))[0];
  }

  /**
   * GET /requests/mine: Current user's requests.
   */
  async mine(userId: string) {
    const list = await this.requests
      .find({ userId: new Types.ObjectId(userId) })
      .sort({ createdAt: -1 });
    return this.present(list);
  }

  /**
   * GET /requests?status=: Loan Desk list of requests.
   */
  async list(query?: { status?: string }) {
    const filter: Record<string, unknown> = {};
    if (query?.status) {
      if (!(Object.values(RequestStatus) as string[]).includes(query.status)) {
        throw new BadRequestException(
          `status must be one of ${Object.values(RequestStatus).join(', ')}.`,
        );
      }
      filter.status = query.status;
    }
    const list = await this.requests.find(filter).sort({ createdAt: -1 });
    return this.present(list);
  }

  /**
   * R10: Loan Desk approves a borrow request. Item becomes RESERVED.
   * Borrower receives in-app notification and simulated email.
   */
  async approve(id: string, desk: AuthUser) {
    if (!isValidObjectId(id)) throw new BadRequestException('Invalid requestId.');
    const req = await this.requests.findById(id);
    if (!req) throw new NotFoundException(`Request ${id} not found.`);
    if (req.status !== RequestStatus.PENDING) {
      throw new ConflictException(`Request is already ${req.status.toLowerCase()}.`);
    }

    const item = await this.itemsService.findDoc(String(req.itemId));
    if (item.status !== ItemStatus.AVAILABLE) {
      throw new ConflictException(
        `${item.name} is no longer available (currently ${item.status.toLowerCase()}).`,
      );
    }

    // Atomically set item status to RESERVED
    await this.itemsService.setStatus(item.id, ItemStatus.RESERVED, [ItemStatus.AVAILABLE]);

    req.status = RequestStatus.APPROVED;
    req.decidedById = new Types.ObjectId(desk.id);
    await req.save();

    await this.notifications.send(
      req.userId,
      NotificationType.REQUEST_APPROVED,
      `Your borrow request for ${item.name} was approved. You may collect it from the Loan Desk.`,
    );

    return (await this.present([req]))[0];
  }

  /**
   * R10: Loan Desk denies a borrow request. Item stays AVAILABLE.
   * Borrower receives in-app notification and simulated email with decision reason.
   */
  async deny(id: string, body: DenyRequestBody, desk: AuthUser) {
    if (!isValidObjectId(id)) throw new BadRequestException('Invalid requestId.');
    const req = await this.requests.findById(id);
    if (!req) throw new NotFoundException(`Request ${id} not found.`);
    if (req.status !== RequestStatus.PENDING) {
      throw new ConflictException(`Request is already ${req.status.toLowerCase()}.`);
    }

    const reason = body?.reason?.trim() || 'No reason provided';
    req.status = RequestStatus.DENIED;
    req.decidedById = new Types.ObjectId(desk.id);
    req.decisionReason = reason;
    await req.save();

    const item = await this.itemsService.findDoc(String(req.itemId));
    await this.notifications.send(
      req.userId,
      NotificationType.REQUEST_DENIED,
      `Your borrow request for ${item.name} was denied: ${reason}`,
    );

    return (await this.present([req]))[0];
  }

  /**
   * POST /requests/:id/cancel: Requester or Loan Desk cancels a request.
   */
  async cancel(id: string, user: AuthUser) {
    if (!isValidObjectId(id)) throw new BadRequestException('Invalid requestId.');
    const req = await this.requests.findById(id);
    if (!req) throw new NotFoundException(`Request ${id} not found.`);

    // If caller is not owner and not Loan Desk / Admin
    if (String(req.userId) !== user.id && user.role !== 'LOAN_DESK' && user.role !== 'IT_ADMIN') {
      throw new ForbiddenException('You cannot cancel someone else’s request.');
    }

    if (req.status === RequestStatus.CANCELLED || req.status === RequestStatus.FULFILLED) {
      throw new ConflictException(`Request is already ${req.status.toLowerCase()}.`);
    }

    if (req.status === RequestStatus.APPROVED) {
      // Revert item from RESERVED to AVAILABLE
      await this.itemsService.setStatus(String(req.itemId), ItemStatus.AVAILABLE);
    }

    req.status = RequestStatus.CANCELLED;
    await req.save();

    return (await this.present([req]))[0];
  }

  private async present(requests: BorrowRequestDoc[]) {
    if (!requests.length) return [];
    const itemIds = [...new Set(requests.map((r) => String(r.itemId)))];
    const userIds = [...new Set(requests.map((r) => String(r.userId)))];

    const [items, users] = await Promise.all([
      this.itemModel.find(
        { _id: { $in: itemIds } },
        'name category status requiresSafetyBriefing maxBorrowDays',
      ),
      this.userModel.find({ _id: { $in: userIds } }, 'name universityId'),
    ]);

    const itemMap = new Map(items.map((i) => [String(i._id), i]));
    const userMap = new Map(users.map((u) => [String(u._id), u]));

    return requests.map((r) => {
      const it = itemMap.get(String(r.itemId));
      const u = userMap.get(String(r.userId));
      return {
        id: String(r._id),
        itemId: String(r.itemId),
        itemName: it?.name,
        itemStatus: it?.status,
        requiresSafetyBriefing: it?.requiresSafetyBriefing,
        userId: String(r.userId),
        universityId: r.universityId || u?.universityId,
        userName: u?.name,
        startDate: r.startDate,
        endDate: r.endDate,
        status: r.status,
        decidedById: r.decidedById ? String(r.decidedById) : undefined,
        decisionReason: r.decisionReason,
        createdAt: r.createdAt,
      };
    });
  }
}
