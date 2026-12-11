import { INestApplication } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import request from 'supertest';
import { Model } from 'mongoose';
import { Fine, Loan, User } from '../src/database/schemas';
import { LoanStatus } from '../src/database/enums';
import { closeApp, createApp, tokenFor } from './helpers';

/** Three fines are seeded directly so each has a known borrower, amount and payment date. */
describe('Fine-payment report and CSV export (R17, R18)', () => {
  let app: INestApplication;
  const token: Record<string, string> = {};
  const as = (uid: string) => ({ Authorization: `Bearer ${token[uid]}` });
  const get = (path: string, uid = 'T2003') => request(app.getHttpServer()).get(path).set(as(uid));

  beforeAll(async () => {
    app = await createApp();
    for (const uid of ['S1001', 'S1002', 'T2001', 'T2003', 'T2004']) {
      token[uid] = await tokenFor(app, uid);
    }
    const users = app.get<Model<User>>(getModelToken(User.name));
    const loans = app.get<Model<Loan>>(getModelToken(Loan.name));
    const fines = app.get<Model<Fine>>(getModelToken(Fine.name));
    const seedLoan = async (uid: string) => {
      const borrower = (await users.findOne({ universityId: uid }))!;
      const base = await loans.findOne({ borrowerUniversityId: 'S1002' });
      return loans.create({
        itemId: base!.itemId,
        borrowerId: borrower._id,
        borrowerUniversityId: uid,
        checkedOutAt: new Date('2026-01-01'),
        dueAt: new Date('2026-01-02'),
        returnedAt: new Date('2026-01-05'),
        checkedOutById: base!.checkedOutById,
        status: LoanStatus.RETURNED,
      });
    };
    const pay = async (uid: string, amountEgp: number, paidAt?: string) => {
      const loan = await seedLoan(uid);
      await fines.create({
        loanId: loan._id,
        borrowerId: loan.borrowerId,
        amountEgp,
        lateDays: 3,
        ...(paidAt && { paidAt: new Date(paidAt), paidAmountEgp: amountEgp }),
      });
    };
    await pay('S1001', 200, '2026-03-10');
    await pay('T2001', 100, '2026-03-20');
    await pay('T2004', 150, '2026-04-01');
    await pay('S1002', 50); // unpaid: never reported
  });
  afterAll(() => closeApp(app));

  it('R17: lists paid fines with university ID, EGP amount and payment date, oldest first', async () => {
    const res = await get('/fines/payments').expect(200);
    expect(res.body).toEqual([
      { borrowerUniversityId: 'S1001', amountEgp: 200, paidAt: '2026-03-10' },
      { borrowerUniversityId: 'T2001', amountEgp: 100, paidAt: '2026-03-20' },
      { borrowerUniversityId: 'T2004', amountEgp: 150, paidAt: '2026-04-01' },
    ]);
  });

  it('R17: filters by an inclusive payment date range, with either bound optional', async () => {
    const ids = async (q: string) =>
      (await get(`/fines/payments?${q}`).expect(200)).body.map((r: any) => r.borrowerUniversityId);
    expect(await ids('from=2026-03-20&to=2026-04-01')).toEqual(['T2001', 'T2004']);
    expect(await ids('from=2026-03-11')).toEqual(['T2001', 'T2004']);
    expect(await ids('to=2026-03-10')).toEqual(['S1001']);
    expect(await ids('from=2026-03-11&to=2026-03-19')).toEqual([]);
    expect(await ids('from=2026-03-10&to=2026-03-10')).toEqual(['S1001']);
  });

  it('R17: rejects malformed dates and a range that ends before it starts', async () => {
    for (const q of ['from=nope', 'to=2026-13-01', 'from=2026-04-01&to=2026-03-01', 'from[]=x']) {
      await get(`/fines/payments?${q}`).expect(400);
    }
  });

  it('R18: the CSV has the same records, columns and values as the report for the same filter, plus the total', async () => {
    const q = 'from=2026-03-01&to=2026-03-31';
    const report = (await get(`/fines/payments?${q}`).expect(200)).body;
    const res = await get(`/fines/payments/export?${q}`).expect(200);
    expect(res.headers['content-type']).toMatch(/text\/csv/);
    expect(res.headers['content-disposition']).toMatch(/attachment; filename="fine-payments\.csv"/);
    const lines = res.text.trim().split('\r\n');
    expect(lines[0]).toBe('University ID,Amount (EGP),Payment date');
    expect(lines.slice(1, -1)).toEqual(
      report.map((r: any) => `${r.borrowerUniversityId},${r.amountEgp},${r.paidAt}`),
    );
    expect(lines.at(-1)).toBe('Total,300,');
    expect(lines).toHaveLength(4);
  });

  it('R18: an empty range exports just the header, and bad dates are refused', async () => {
    const res = await get('/fines/payments/export?from=2030-01-01').expect(200);
    expect(res.text).toBe('University ID,Amount (EGP),Payment date\r\n');
    await get('/fines/payments/export?from=bad').expect(400);
  });

  it('R17/R18/R03: only Finance Officers (and IT Admin) may read the report or export', async () => {
    for (const path of ['/fines/payments', '/fines/payments/export']) {
      await get(path, 'T2004').expect(200);
      await get(path, 'T2001').expect(403);
      await get(path, 'S1001').expect(403);
      await request(app.getHttpServer()).get(path).expect(401);
    }
  });
});
