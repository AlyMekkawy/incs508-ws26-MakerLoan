import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { parseDateOnly, toDateOnly } from '../common/dates';
import { Fine, User } from '../database/schemas';
import { toCsv } from './csv';

export interface PaymentsQuery {
  from?: unknown;
  to?: unknown;
}

export interface PaymentRow {
  borrowerUniversityId: string;
  amountEgp: number;
  paidAt: string;
}

const CSV_HEADER = ['University ID', 'Amount (EGP)', 'Payment date'];

/** R17: fine-payment report by payment date. R18: the same rows and total as CSV. */
@Injectable()
export class PaymentsReportService {
  constructor(
    @InjectModel(Fine.name) private fines: Model<Fine>,
    @InjectModel(User.name) private users: Model<User>,
  ) {}

  async report(query: PaymentsQuery): Promise<PaymentRow[]> {
    const from = this.parseBound(query?.from, 'from');
    const to = this.parseBound(query?.to, 'to');
    if (from && to && from > to) throw new BadRequestException('from must not be after to.');

    const range = { ...(from && { $gte: from }), ...(to && { $lte: to }) };
    const paid = await this.fines
      .find({ paidAt: { $ne: null, ...range } })
      .sort({ paidAt: 1, _id: 1 });
    const users = await this.users.find(
      { _id: { $in: paid.map((f) => f.borrowerId) } },
      'universityId',
    );
    const universityId = new Map(users.map((u) => [String(u._id), u.universityId]));
    return paid.map((f) => ({
      borrowerUniversityId: universityId.get(String(f.borrowerId)) ?? '',
      amountEgp: f.paidAmountEgp ?? f.amountEgp,
      paidAt: toDateOnly(f.paidAt!),
    }));
  }

  async exportCsv(query: PaymentsQuery): Promise<string> {
    const rows = await this.report(query);
    const cells = rows.map((r) => [r.borrowerUniversityId, r.amountEgp, r.paidAt]);
    // Same total line as the report page, which shows none when there are no payments.
    if (rows.length) cells.push(['Total', rows.reduce((sum, r) => sum + r.amountEgp, 0), '']);
    return toCsv(CSV_HEADER, cells);
  }

  private parseBound(value: unknown, name: string): Date | undefined {
    if (value === undefined || value === '') return undefined;
    const date = parseDateOnly(value);
    if (!date) throw new BadRequestException(`${name} must be a date (YYYY-MM-DD).`);
    return date;
  }
}
