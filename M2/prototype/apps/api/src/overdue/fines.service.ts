import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model, Types } from 'mongoose';
import { Fine, FineDoc, Item, Loan, LoanDoc, User } from '../database/schemas';
import { LoanStatus } from '../database/enums';
import { ClockService } from '../clock/clock.service';
import { calculateFine, countLateDays } from '../fines/fine.calculator';
import { formatDue, Notifier, NotificationType } from './notifier';
import { parseDateOnly, startOfUtcDay, toDateOnly } from '../common/dates';
import type { FinesHook } from '../loans/loans.service';

/** R19: body of POST /fines/:id/pay. */
export interface PaymentBody {
  amountEgp?: unknown;
  paidAt?: unknown;
}

export interface FineQuery {
  borrowerId?: string;
  borrowerUniversityId?: string;
  status?: string;
}

/**
 * R12 + R13: overdue marking, fines and the request block. R19 + R20: full-payment recording.
 */
@Injectable()
export class FinesService implements FinesHook {
  constructor(
    @InjectModel(Fine.name) private fines: Model<Fine>,
    @InjectModel(Loan.name) private loans: Model<Loan>,
    @InjectModel(Item.name) private items: Model<Item>,
    @InjectModel(User.name) private users: Model<User>,
    private clock: ClockService,
    private notifier: Notifier,
  ) {}

  // ---- R12: block ------------------------------------------------------------------------

  /** True while the user has any fine with no payment recorded. */
  async isBlocked(userId: string | Types.ObjectId): Promise<boolean> {
    return !!(await this.fines.exists({ borrowerId: userId, paidAt: null }));
  }

  /** For POST /requests: evaluates any newly overdue loans, then throws 403 if blocked. */
  async assertCanRequest(userId: string | Types.ObjectId) {
    await this.syncOverdue(userId);
    const total = await this.unpaidTotal(userId);
    if (!total) return;
    throw new ForbiddenException(
      `You have an unpaid overdue fine of ${total} EGP. New borrow requests are blocked until ` +
        `all your outstanding fines are paid in full.`,
    );
  }

  /** For POST /loans/checkout: the same R12 block, worded for the Loan Desk. */
  async assertCanBorrow(userId: string | Types.ObjectId, universityId: string) {
    await this.syncOverdue(userId);
    const total = await this.unpaidTotal(userId);
    if (!total) return;
    throw new ForbiddenException(
      `${universityId} has an unpaid overdue fine of ${total} EGP. Check-outs are blocked until ` +
        `all outstanding fines are paid in full.`,
    );
  }

  /** Sum of the borrower's fines that have no payment recorded (0 = not blocked). */
  private async unpaidTotal(userId: string | Types.ObjectId): Promise<number> {
    const unpaid = await this.fines.find({ borrowerId: userId, paidAt: null }, 'amountEgp');
    return unpaid.reduce((sum, f) => sum + f.amountEgp, 0);
  }

  // ---- R12 + R13: scheduler steps --------------------------------------------------------

  /** Only this borrower's loans: a request or check-out must not notify or fail on other users' loans. */
  private async syncOverdue(borrowerId: string | Types.ObjectId) {
    const now = this.clock.now();
    await this.markOverdue(now, borrowerId);
    await this.refreshFines(now, borrowerId);
  }

  /** Flips unreturned loans past dueAt from ACTIVE to OVERDUE and tells the borrower. */
  async markOverdue(now: Date, borrowerId?: string | Types.ObjectId): Promise<number> {
    const late = await this.loans.find({
      status: LoanStatus.ACTIVE,
      returnedAt: null,
      dueAt: { $lt: now },
      ...(borrowerId && { borrowerId }),
    });
    let marked = 0;
    for (const loan of late) {
      const res = await this.loans.updateOne(
        { _id: loan._id, status: LoanStatus.ACTIVE },
        { status: LoanStatus.OVERDUE },
      );
      if (res.modifiedCount !== 1) continue; // returned or marked by a parallel run
      marked++;
      await this.notifier.send(
        loan.borrowerId,
        NotificationType.OVERDUE,
        `${await this.itemName(loan)} was due on ${formatDue(loan.dueAt)} and is now overdue. ` +
          `A fine of ${calculateFine(loan.dueAt, now)} EGP applies and grows by 50 EGP per extra day. ` +
          `New borrow requests are blocked until all outstanding fines are paid.`,
      );
    }
    return marked;
  }

  /** Creates or updates the fine of every overdue, unreturned loan. Paid fines are left as they are. */
  async refreshFines(now: Date, borrowerId?: string | Types.ObjectId): Promise<number> {
    const open = await this.loans.find({
      status: LoanStatus.OVERDUE,
      returnedAt: null,
      ...(borrowerId && { borrowerId }),
    });
    let changed = 0;
    for (const loan of open) {
      if (await this.upsertFine(loan, now)) changed++;
    }
    return changed;
  }

  /** Called by LoansService when an overdue item comes back: fixes the fine at the return time. */
  async onReturn(loan: LoanDoc) {
    await this.upsertFine(loan, loan.returnedAt ?? this.clock.now());
  }

  private async upsertFine(loan: LoanDoc, at: Date): Promise<boolean> {
    const lateDays = countLateDays(loan.dueAt, at);
    if (lateDays === 0) return false;
    const amountEgp = calculateFine(loan.dueAt, at);
    const inserted = await this.fines.updateOne(
      { loanId: loan._id },
      { $setOnInsert: { borrowerId: loan.borrowerId, amountEgp, lateDays } },
      { upsert: true },
    );
    if (inserted.upsertedCount) return true;

    // Evaluate payment and the previous amount at write time so overlapping checks
    // cannot reduce the fine or change an amount that Finance has already settled.
    const updated = await this.fines.updateOne(
      { loanId: loan._id, paidAt: null, lateDays: { $lt: lateDays } },
      { $set: { amountEgp, lateDays } },
    );
    return updated.modifiedCount === 1;
  }

  // ---- API -------------------------------------------------------------------------------

  /** GET /fines/mine */
  async mine(userId: string) {
    await this.syncOverdue(userId);
    const fines = await this.fines.find({ borrowerId: userId });
    return this.present(fines);
  }

  /** GET /fines?borrowerId=&borrowerUniversityId=&status=unpaid|paid (Finance Officer, Loan Desk) */
  async list(query: FineQuery) {
    const filter: Record<string, unknown> = {};
    if (query?.borrowerId !== undefined) {
      if (typeof query.borrowerId !== 'string') {
        throw new BadRequestException('borrowerId must be a string.');
      }
      if (query.borrowerId) {
        if (!isValidObjectId(query.borrowerId))
          throw new BadRequestException('Invalid borrowerId.');
        filter.borrowerId = query.borrowerId;
      }
    }
    if (query?.borrowerUniversityId !== undefined) {
      if (typeof query.borrowerUniversityId !== 'string') {
        throw new BadRequestException('borrowerUniversityId must be a string.');
      }
      const trimmed = query.borrowerUniversityId.trim().toUpperCase();
      if (trimmed) {
        const user = await this.users.findOne({ universityId: trimmed });
        if (!user) return [];
        filter.borrowerId = user._id;
      }
    }
    if (query?.status !== undefined) {
      if (typeof query.status !== 'string') {
        throw new BadRequestException('status must be a string.');
      }
      if (query.status === 'unpaid') filter.paidAt = null;
      else if (query.status === 'paid') filter.paidAt = { $ne: null };
      else if (query.status) throw new BadRequestException('status must be unpaid or paid.');
    }
    return this.present(await this.fines.find(filter));
  }

  /**
   * POST /fines/:id/pay: R19 records one full payment (amount + date) and R20 lifts the borrower's
   * restriction in the same call when no unpaid fine remains.
   */
  async pay(id: string, body: PaymentBody = {}) {
    const found = isValidObjectId(id) ? await this.fines.findById(id) : null;
    if (!found) throw new NotFoundException(`Fine ${id} not found.`);
    if (found.paidAt) throw new ConflictException('A payment is already recorded for this fine.');

    // An unreturned loan's fine keeps growing, so settle against its current amount.
    await this.syncOverdue(found.borrowerId);
    const fine = (await this.fines.findById(found._id))!;
    const paidAt = this.parsePayment(body, fine.amountEgp);

    // Atomic: two Finance Officers cannot settle the same fine twice, and a fine that grew
    // in the meantime no longer matches the amount that was paid.
    const paid = await this.fines.findOneAndUpdate(
      { _id: fine._id, paidAt: null, amountEgp: fine.amountEgp },
      { paidAt, paidAmountEgp: fine.amountEgp },
      { new: true },
    );
    if (!paid) throw new ConflictException('A payment is already recorded for this fine.');

    await this.notifier.send(
      paid.borrowerId,
      NotificationType.FINE_PAID,
      `Your overdue fine payment of ${paid.amountEgp} EGP was recorded. ` +
        ((await this.isBlocked(paid.borrowerId))
          ? 'You still have other unpaid fines.'
          : 'You can make new borrow requests again.'),
    );
    return (await this.present([paid]))[0];
  }

  /** R19: the amount must equal the fine and the date must be a real date that is not in the future. */
  private parsePayment(body: PaymentBody, fineAmountEgp: number): Date {
    const { amountEgp, paidAt } = body ?? {};
    if (typeof amountEgp !== 'number' || !Number.isFinite(amountEgp)) {
      throw new BadRequestException('amountEgp is required and must be a number.');
    }
    if (amountEgp !== fineAmountEgp) {
      throw new BadRequestException(
        `Only the full amount can be recorded: this fine is ${fineAmountEgp} EGP, not ${amountEgp} EGP.`,
      );
    }
    const date = parseDateOnly(paidAt);
    if (!date) throw new BadRequestException('paidAt is required and must be a date (YYYY-MM-DD).');
    if (date > startOfUtcDay(this.clock.now())) {
      throw new BadRequestException('paidAt cannot be in the future.');
    }
    return date;
  }

  /** Adds item, loan and borrower details for display; keeps every contract field as-is. */
  private async present(fines: FineDoc[]) {
    const loans = await this.loans.find({ _id: { $in: fines.map((f) => f.loanId) } });
    const loanById = new Map(loans.map((l) => [String(l._id), l]));
    const items = await this.items.find({ _id: { $in: loans.map((l) => l.itemId) } }, 'name');
    const itemName = new Map(items.map((i) => [String(i._id), i.name]));
    const users = await this.users.find(
      { _id: { $in: fines.map((f) => f.borrowerId) } },
      'name universityId',
    );
    const userById = new Map(users.map((u) => [String(u._id), u]));
    return fines
      .map((f) => {
        const loan = loanById.get(String(f.loanId));
        const user = userById.get(String(f.borrowerId));
        return {
          id: String(f._id),
          loanId: f.loanId,
          borrowerId: f.borrowerId,
          amountEgp: f.amountEgp,
          lateDays: f.lateDays,
          paidAt: f.paidAt && toDateOnly(f.paidAt),
          paidAmountEgp: f.paidAmountEgp,
          paid: !!f.paidAt,
          itemName: loan ? itemName.get(String(loan.itemId)) : undefined,
          dueAt: loan?.dueAt,
          returnedAt: loan?.returnedAt,
          loanStatus: loan?.status,
          borrowerUniversityId: user?.universityId,
          borrowerName: user?.name,
        };
      })
      .sort((a, b) => Number(a.paid) - Number(b.paid) || +(b.dueAt ?? 0) - +(a.dueAt ?? 0));
  }

  private async itemName(loan: Loan) {
    return (await this.items.findById(loan.itemId, 'name'))?.name ?? 'Your borrowed item';
  }
}
