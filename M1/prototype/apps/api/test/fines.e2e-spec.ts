import { INestApplication } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import request from 'supertest';
import { Model } from 'mongoose';
import { Loan, Notification, User } from '../src/database/schemas';
import { ClockService } from '../src/clock/clock.service';
import { FinesService } from '../src/overdue/fines.service';
import { calculateFine } from '../src/fines/fine.calculator';
import { closeApp, createApp, tokenFor } from './helpers';

const HOUR = 3600 * 1000;

describe('Overdue marking, request blocking and fines (R12, R13)', () => {
  let app: INestApplication;
  const token: Record<string, string> = {};
  const userId: Record<string, string> = {};
  const http = () => request(app.getHttpServer());
  const as = (uid: string) => ({ Authorization: `Bearer ${token[uid]}` });
  const fines = () => app.get(FinesService);
  const itemId = async (name: string) =>
    (await http().get(`/items?q=${encodeURIComponent(name)}`)).body[0].id;
  const checkout = async (name: string, borrower = 'S1001') =>
    (
      await http()
        .post('/loans/checkout')
        .set(as('T2001'))
        .send({ borrowerUniversityId: borrower, itemId: await itemId(name) })
        .expect(201)
    ).body;
  const advance = (hours: number) =>
    http().post('/demo/advance-time').set(as('S1001')).send({ hours }).expect(200);
  const myFines = async (uid: string) =>
    (await http().get('/fines/mine').set(as(uid)).expect(200)).body;
  const fineForLoan = async (uid: string, loanId: string) =>
    (await myFines(uid)).find((f: any) => f.loanId === loanId);
  const pay = (fineId: string, uid: string, body: object) =>
    http().post(`/fines/${fineId}/pay`).set(as(uid)).send(body);
  const today = () => new Date().toISOString();

  beforeAll(async () => {
    app = await createApp();
    const users = app.get<Model<User>>(getModelToken(User.name));
    for (const uid of ['S1001', 'S1002', 'T2001', 'T2002', 'T2003', 'T2004']) {
      token[uid] = await tokenFor(app, uid);
      userId[uid] = String((await users.findOne({ universityId: uid }))!._id);
    }
  });
  afterAll(() => closeApp(app));
  afterEach(() => app.get(ClockService).reset());

  it('R12: the seeded overdue loan (S1002) has its fine from start-up, using calculateFine', async () => {
    const [fine] = await myFines('S1002');
    const loan = await app.get<Model<Loan>>(getModelToken(Loan.name)).findById(fine.loanId);
    expect(fine.amountEgp).toBe(calculateFine(loan!.dueAt, new Date()));
    expect(fine.amountEgp).toBeGreaterThanOrEqual(150);
    expect(await fines().isBlocked(userId.S1002)).toBe(true);
  });

  it('R12: an overdue loan flips to OVERDUE, gets a fine and the borrower is told', async () => {
    expect(await fines().isBlocked(userId.S1001)).toBe(false);
    const loan = await checkout('Hot Glue Gun'); // maxBorrowDays 7

    const res = await advance(7 * 24 + 1); // 1 hour late
    expect(res.body.markedOverdue).toBe(1);
    const loans = await http().get('/loans?status=OVERDUE').set(as('T2001')).expect(200);
    expect(loans.body.map((l: any) => l.id)).toContain(loan.id);

    const fine = await fineForLoan('S1001', loan.id);
    expect(fine).toMatchObject({ amountEgp: 100, lateDays: 1, paid: false });
    expect(fine.itemName).toBe('Hot Glue Gun');

    const note = await app
      .get<Model<Notification>>(getModelToken(Notification.name))
      .findOne({ userId: userId.S1001, type: 'OVERDUE' });
    expect(note!.message).toMatch(/Hot Glue Gun .* is now overdue/);
  });

  it('R13: the fine grows by the P4 timetable while the item stays out', async () => {
    const loan = (
      await http().get('/loans?borrowerUniversityId=S1001&status=OVERDUE').set(as('T2001'))
    ).body[0];
    await advance(7 * 24 + 25); // 25 hours late -> day 2
    expect((await fineForLoan('S1001', loan.id)).amountEgp).toBe(150);
    await advance(120); // 145 hours late (just over 6 days) -> day 7
    expect(await fineForLoan('S1001', loan.id)).toMatchObject({ amountEgp: 400, lateDays: 7 });
  });

  it('R12: a borrower with an unpaid fine is blocked from new requests with a clear message', async () => {
    expect(await fines().isBlocked(userId.S1001)).toBe(true);
    await expect(fines().assertCanRequest(userId.S1001)).rejects.toThrow(
      /unpaid overdue fine of \d+ EGP\. New borrow requests are blocked/,
    );
    await expect(fines().assertCanRequest(userId.T2002)).resolves.toBeUndefined();
  });

  it('R12: Loan Desk and students cannot record a payment (403)', async () => {
    const [fine] = await myFines('S1002');
    const body = { amount: fine.amountEgp, currency: 'EGP', date: today() };
    await pay(fine.id, 'T2001', body).expect(403);
    await pay(fine.id, 'S1002', body).expect(403);
    await pay(fine.id, 'T2002', body).expect(403);
    expect(await fines().isBlocked(userId.S1002)).toBe(true);
  });

  it('R12: payment input is validated', async () => {
    const [fine] = await myFines('S1002');
    const ok = { amount: 200, currency: 'EGP', date: today() };
    for (const bad of [
      { ...ok, amount: 0 },
      { ...ok, amount: 'abc' },
      { currency: 'EGP', date: today() },
      { ...ok, currency: 'EG' },
      { ...ok, date: 'not a date' },
      { ...ok, date: new Date(Date.now() + 3 * 24 * HOUR).toISOString() },
    ]) {
      await pay(fine.id, 'T2003', bad).expect(400);
    }
    await pay('000000000000000000000000', 'T2003', ok).expect(404);
    await pay('nope', 'T2003', ok).expect(404);
  });

  it('R12: a Finance Officer records the payment and the borrower is unblocked immediately', async () => {
    const [fine] = await myFines('S1002');
    const res = await pay(fine.id, 'T2003', {
      amount: fine.amountEgp,
      currency: 'egp',
      date: today(),
    }).expect(200);
    expect(res.body).toMatchObject({ paid: true, paidAmount: fine.amountEgp, paidCurrency: 'EGP' });
    expect(res.body.paidAt).toBeDefined();
    expect(await fines().isBlocked(userId.S1002)).toBe(false);
    await expect(fines().assertCanRequest(userId.S1002)).resolves.toBeUndefined();

    const note = await app
      .get<Model<Notification>>(getModelToken(Notification.name))
      .findOne({ userId: userId.S1002, type: 'FINE_PAID' });
    expect(note!.message).toMatch(/can make new borrow requests again/);

    await pay(fine.id, 'T2003', { amount: 1, currency: 'EGP', date: today() }).expect(409);
    // a paid fine is settled: later scheduler runs do not change it
    await advance(48);
    expect((await myFines('S1002'))[0].amountEgp).toBe(fine.amountEgp);
  });

  it('R13: returning an overdue item fixes the fine at the return time (FinesService.onReturn)', async () => {
    const loan = await checkout('Precision Screwdriver Set', 'S1002'); // maxBorrowDays 7
    await advance(7 * 24 + 30); // 30 hours late -> day 2
    await http().post(`/loans/${loan.id}/return`).set(as('T2001')).expect(200);
    const fine = await fineForLoan('S1002', loan.id);
    expect(fine).toMatchObject({ amountEgp: 150, lateDays: 2, loanStatus: 'RETURNED' });
    await advance(72);
    expect((await fineForLoan('S1002', loan.id)).amountEgp).toBe(150);
    expect(await fines().isBlocked(userId.S1002)).toBe(true); // returned, but still unpaid
  });

  it('R13: an item returned late before the scheduler ran still gets its fine', async () => {
    const loan = await checkout('Digital Caliper', 'T2002'); // maxBorrowDays 7
    app.get(ClockService).advanceHours(7 * 24 + 2); // no checks run in between
    await http().post(`/loans/${loan.id}/return`).set(as('T2001')).expect(200);
    expect(await fineForLoan('T2002', loan.id)).toMatchObject({ amountEgp: 100, lateDays: 1 });
  });

  it('R12: IT Admin may also record a payment; Finance and Loan Desk can list fines', async () => {
    const unpaid = await http()
      .get('/fines?borrowerUniversityId=S1002&status=unpaid')
      .set(as('T2003'))
      .expect(200);
    expect(unpaid.body).toHaveLength(1);
    expect(unpaid.body[0]).toMatchObject({ borrowerUniversityId: 'S1002', paid: false });
    await pay(unpaid.body[0].id, 'T2004', {
      amount: 150,
      currency: 'EGP',
      date: today(),
    }).expect(200);
    expect(await fines().isBlocked(userId.S1002)).toBe(false);

    const desk = await http().get('/fines?status=paid').set(as('T2001')).expect(200);
    expect(desk.body.length).toBeGreaterThanOrEqual(2);
    await http().get('/fines').set(as('S1001')).expect(403);
    await http().get('/fines?status=whatever').set(as('T2003')).expect(400);
    await http().get('/fines/mine').expect(401);
  });
});
