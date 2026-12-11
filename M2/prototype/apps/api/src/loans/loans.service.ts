import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model, Types } from 'mongoose';
import { BorrowRequest, Item, Loan, LoanDoc, User } from '../database/schemas';
import { ItemStatus, LoanStatus, RequestStatus } from '../database/enums';
import { ItemsService } from '../items/items.service';
import { AuthUser } from '../auth/auth.service';
import { ClockService } from '../clock/clock.service';
import { NotificationsService, NotificationType } from '../notifications/notifications.service';

export const FINES_SERVICE = 'FinesService';
export interface FinesHook {
  onReturn(loan: LoanDoc): Promise<unknown> | unknown;
  /** R12: throws 403 while the borrower has an unpaid fine. */
  assertCanBorrow(userId: Types.ObjectId, universityId: string): Promise<void>;
}

const DAY = 24 * 60 * 60 * 1000;

export interface CheckoutBody {
  borrowerUniversityId?: string;
  itemId?: string;
  requestId?: string;
}

@Injectable()
export class LoansService {
  constructor(
    @InjectModel(Loan.name) private loans: Model<Loan>,
    @InjectModel(User.name) private users: Model<User>,
    @InjectModel(Item.name) private itemModel: Model<Item>,
    @InjectModel(BorrowRequest.name) private requests: Model<BorrowRequest>,
    private items: ItemsService,
    private clock: ClockService,
    private notifications: NotificationsService,
    @Optional() @Inject(FINES_SERVICE) private fines?: FinesHook,
  ) {}

  /** R05: Loan Desk checks an item out against the borrower's university ID. */
  async checkout(body: CheckoutBody, desk: AuthUser) {
    const universityId =
      typeof body?.borrowerUniversityId === 'string'
        ? body.borrowerUniversityId.trim().toUpperCase()
        : '';
    const itemId = typeof body?.itemId === 'string' ? body.itemId.trim() : '';
    if (!universityId || !itemId) {
      throw new BadRequestException('borrowerUniversityId and itemId are required.');
    }
    const borrower = await this.users.findOne({ universityId });
    if (!borrower) throw new NotFoundException(`No user with university ID ${universityId}.`);
    const item = await this.items.findDoc(itemId);

    // A RESERVED item may only go to the borrower whose request was approved.
    let request = null;
    const now = this.clock.now();
    if (item.status === ItemStatus.RESERVED) {
      const filter: Record<string, unknown> = {
        itemId: item._id,
        userId: borrower._id,
        status: RequestStatus.APPROVED,
      };
      if (body.requestId !== undefined) {
        if (typeof body.requestId !== 'string' || !isValidObjectId(body.requestId)) {
          throw new BadRequestException('Invalid requestId.');
        }
        filter._id = body.requestId;
      }
      request = await this.requests.findOne(filter);
      if (!request) {
        throw new ConflictException(
          `${item.name} is reserved for someone else (no approved request for ${universityId}).`,
        );
      }
      if (now < request.startDate || now >= request.endDate) {
        throw new ConflictException('Pickup is only allowed during the approved borrowing period.');
      }
    } else if (body.requestId !== undefined) {
      throw new ConflictException('This reservation is no longer active.');
    } else if (item.status !== ItemStatus.AVAILABLE) {
      throw new ConflictException(`${item.name} is already ${item.status.toLowerCase()}.`);
    }

    // R12: a borrower with an unpaid overdue fine cannot take anything out, even at the desk.
    try {
      await this.fines?.assertCanBorrow(borrower._id, universityId);
    } catch (error) {
      // A blocked borrower cannot pick up, so release their hold instead of locking the item
      // for the rest of the approved period.
      if (request) {
        const expired = await this.requests.updateOne(
          { _id: request._id, status: RequestStatus.APPROVED },
          { status: RequestStatus.EXPIRED, decisionReason: 'Cancelled because of an unpaid fine' },
        );
        const released = expired.modifiedCount
          ? await this.itemModel.findOneAndUpdate(
              { _id: item._id, status: ItemStatus.RESERVED },
              { status: ItemStatus.AVAILABLE },
              { new: true },
            )
          : null;
        if (released) this.items.changes.next(released);
        if (expired.modifiedCount) {
          await this.notifications.send(
            borrower._id,
            NotificationType.RESERVATION_CANCELLED,
            `Your reservation for ${item.name} was cancelled because you have an unpaid fine. ` +
              `You can request it again once all your fines are paid.`,
          );
        }
      }
      throw error;
    }

    if (request) {
      const claim = await this.requests.updateOne(
        { _id: request._id, status: RequestStatus.APPROVED },
        { status: RequestStatus.FULFILLED },
      );
      if (!claim.modifiedCount)
        throw new ConflictException('This reservation is no longer active.');
    }

    // Atomic: fails with 409 if another desk changed the item meanwhile.
    let changedItem = false;
    let loan;
    try {
      await this.items.setStatus(item.id, ItemStatus.BORROWED, [item.status]);
      changedItem = true;
      loan = await this.loans.create({
        itemId: item._id,
        borrowerId: borrower._id,
        borrowerUniversityId: universityId,
        requestId: request?._id,
        checkedOutAt: now,
        dueAt: request?.endDate ?? new Date(now.getTime() + item.maxBorrowDays * DAY),
        checkedOutById: desk.id,
        status: LoanStatus.ACTIVE,
      });
    } catch (error) {
      if (changedItem) await this.items.setStatus(item.id, item.status, [ItemStatus.BORROWED]);
      if (request) await request.updateOne({ status: RequestStatus.APPROVED });
      throw error;
    }
    return (await this.withItemNames([loan]))[0];
  }

  /** R05: Loan Desk records the return; item goes back to AVAILABLE. */
  async return(loanId: string) {
    if (!isValidObjectId(loanId)) throw new NotFoundException(`Loan ${loanId} not found.`);
    const now = this.clock.now();
    const loan = await this.loans.findOneAndUpdate(
      { _id: loanId, status: { $in: [LoanStatus.ACTIVE, LoanStatus.OVERDUE] } },
      { status: LoanStatus.RETURNED, returnedAt: now },
      { new: true },
    );
    if (!loan) {
      if (!(await this.loans.exists({ _id: loanId }))) {
        throw new NotFoundException(`Loan ${loanId} not found.`);
      }
      throw new ConflictException('Loan is already returned.');
    }
    await this.items.setStatus(String(loan.itemId), ItemStatus.AVAILABLE, [ItemStatus.BORROWED]);
    if (now > loan.dueAt) await this.fines?.onReturn(loan);
    return (await this.withItemNames([loan]))[0];
  }

  async list(query: { status?: unknown; borrowerUniversityId?: unknown }) {
    const filter: Record<string, unknown> = {};
    if (query?.status !== undefined) {
      if (typeof query.status !== 'string') {
        throw new BadRequestException('status must be a string.');
      }
      if (query.status) {
        if (!(Object.values(LoanStatus) as string[]).includes(query.status)) {
          throw new BadRequestException(
            `status must be one of ${Object.values(LoanStatus).join(', ')}.`,
          );
        }
        filter.status = query.status;
      }
    }
    if (query?.borrowerUniversityId !== undefined) {
      if (typeof query.borrowerUniversityId !== 'string') {
        throw new BadRequestException('borrowerUniversityId must be a string.');
      }
      const trimmed = query.borrowerUniversityId.trim().toUpperCase();
      if (trimmed) filter.borrowerUniversityId = trimmed;
    }
    const loans = await this.loans.find(filter).sort({ dueAt: 1 });
    return this.withItemNames(loans);
  }

  /** Adds itemName for display; keeps every contract field as-is. */
  private async withItemNames(loans: LoanDoc[]) {
    const items = await this.itemModel.find({ _id: { $in: loans.map((l) => l.itemId) } }, 'name');
    const names = new Map(items.map((i) => [String(i._id), i.name]));
    return loans.map((l) => ({ ...l.toJSON(), itemName: names.get(String(l.itemId)) }));
  }
}
