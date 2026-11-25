import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model } from 'mongoose';
import { BorrowRequest, Item, Loan, LoanDoc, User } from '../database/schemas';
import { ItemStatus, LoanStatus, RequestStatus } from '../database/enums';
import { ItemsService } from '../items/items.service';
import { AuthUser } from '../auth/auth.service';
import { ClockService } from '../clock/clock.service';

/**
 * Member 3 registers this token in their module:
 *   { provide: FINES_SERVICE, useExisting: FinesService }
 * Until then, returns simply skip the fine hook.
 */
export const FINES_SERVICE = 'FinesService';
export interface FinesHook {
  onReturn(loan: LoanDoc): Promise<unknown> | unknown;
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
    @Optional() @Inject(FINES_SERVICE) private fines?: FinesHook,
  ) {}

  /** R05: Loan Desk checks an item out against the borrower's university ID. */
  async checkout(body: CheckoutBody, desk: AuthUser) {
    const universityId = body?.borrowerUniversityId?.trim().toUpperCase();
    if (!universityId || !body.itemId) {
      throw new BadRequestException('borrowerUniversityId and itemId are required.');
    }
    const borrower = await this.users.findOne({ universityId });
    if (!borrower) throw new NotFoundException(`No user with university ID ${universityId}.`);
    const item = await this.items.findDoc(body.itemId);

    // A RESERVED item may only go to the borrower whose request was approved.
    let request = null;
    if (item.status === ItemStatus.RESERVED) {
      const filter: Record<string, unknown> = {
        itemId: item._id,
        userId: borrower._id,
        status: RequestStatus.APPROVED,
      };
      if (body.requestId) {
        if (!isValidObjectId(body.requestId)) throw new BadRequestException('Invalid requestId.');
        filter._id = body.requestId;
      }
      request = await this.requests.findOne(filter);
      if (!request) {
        throw new ConflictException(
          `${item.name} is reserved for someone else (no approved request for ${universityId}).`,
        );
      }
    } else if (item.status !== ItemStatus.AVAILABLE) {
      throw new ConflictException(`${item.name} is already ${item.status.toLowerCase()}.`);
    }

    // Atomic: fails with 409 if another desk changed the item meanwhile.
    await this.items.setStatus(item.id, ItemStatus.BORROWED, [item.status]);
    const now = this.clock.now(); // demo clock (P3-05), real time otherwise
    const loan = await this.loans.create({
      itemId: item._id,
      borrowerId: borrower._id,
      borrowerUniversityId: universityId,
      requestId: request?._id,
      checkedOutAt: now,
      dueAt: request?.endDate ?? new Date(now.getTime() + item.maxBorrowDays * DAY),
      checkedOutById: desk.id,
      status: LoanStatus.ACTIVE,
    });
    if (request) await request.updateOne({ status: RequestStatus.FULFILLED });
    return (await this.withItemNames([loan]))[0];
  }

  /** R05: Loan Desk records the return; item goes back to AVAILABLE. */
  async return(loanId: string) {
    const loan = isValidObjectId(loanId) ? await this.loans.findById(loanId) : null;
    if (!loan) throw new NotFoundException(`Loan ${loanId} not found.`);
    if (loan.status === LoanStatus.RETURNED)
      throw new ConflictException('Loan is already returned.');
    const now = this.clock.now(); // demo clock (P3-05), real time otherwise
    const wasOverdue = loan.status === LoanStatus.OVERDUE || now > loan.dueAt;
    loan.returnedAt = now;
    loan.status = LoanStatus.RETURNED;
    await loan.save();
    await this.items.setStatus(String(loan.itemId), ItemStatus.AVAILABLE);
    if (wasOverdue) await this.fines?.onReturn(loan);
    return (await this.withItemNames([loan]))[0];
  }

  async list(query: { status?: string; borrowerUniversityId?: string }) {
    const filter: Record<string, unknown> = {};
    if (query.status) {
      if (!(Object.values(LoanStatus) as string[]).includes(query.status)) {
        throw new BadRequestException(
          `status must be one of ${Object.values(LoanStatus).join(', ')}.`,
        );
      }
      filter.status = query.status;
    }
    if (query.borrowerUniversityId)
      filter.borrowerUniversityId = query.borrowerUniversityId.trim().toUpperCase();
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
