import { INestApplication } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import request from 'supertest';
import { Model, Types } from 'mongoose';
import { Fine, Notification, User } from '../src/database/schemas';
import { ClockService } from '../src/clock/clock.service';
import { FinesService } from '../src/overdue/fines.service';
import { closeApp, createApp, tokenFor } from './helpers';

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
  const pay = (fineId: string, uid: string) =>
    http().post(`/fines/${fineId}/pay`).set(as(uid)).send();

  beforeAll(async () => {
    app = await createApp();
    const users = app.get<Model<User>>(getModelToken(User.name));
    for (const uid of ['S1001', 'S1002', 'T2001', 'T2002', 'T2003', 'T2004', 'T2005']) {
      token[uid] = await tokenFor(app, uid);
      userId[uid] = String((await users.findOne({ universityId: uid }))!._id);
    }
  });
  afterAll(() => closeApp(app));
  afterEach(() => app.get(ClockService).reset());

  it('R12: startup records the seeded overdue loan fine before the borrower opens My fines', async () => {
    const fineModel = app.get<Model<Fine>>(getModelToken(Fine.name));
    const fine = await fineModel.findOne({ borrowerId: userId.S1002 });
    expect(fine).toMatchObject({ amountEgp: 200, lateDays: 3 });
    expect(await myFines('S1002')).toContainEqual(
      expect.objectContaining({ id: String(fine!._id), itemName: 'Digital Multimeter' }),
    );
    expect(await fines().isBlocked(userId.S1002)).toBe(true);
  });

  it('R12: the Loan Desk cannot check an item out directly to a borrower with an unpaid fine', async () => {
    // Expected to FAIL until LoansService.checkout checks FinesService (see docs/TEST-REVIEW.md).
    const id = await itemId('Raspberry Pi 5 Kit');
    const res = await http()
      .post('/loans/checkout')
      .set(as('T2001'))
      .send({ borrowerUniversityId: 'S1002', itemId: id });
    try {
      expect(res.status).toBe(403);
      expect(res.body.message).toMatch(/unpaid overdue fine/);
      expect((await http().get(`/items/${id}`)).body.status).toBe('AVAILABLE');
    } finally {
      // keep later tests isolated if the check-out went through
      if (res.status === 201) {
        await http().post(`/loans/${res.body.id}/return`).set(as('T2001')).expect(200);
      }
    }
  });

  it('R12: a loan returned on time is never marked overdue and gets no fine', async () => {
    const loan = await checkout('DSLR Camera', 'T2004'); // maxBorrowDays 5
    await http().post(`/loans/${loan.id}/return`).set(as('T2001')).expect(200);
    await advance(6 * 24); // well past the original due date
    const history = await http()
      .get('/loans?borrowerUniversityId=T2004')
      .set(as('T2001'))
      .expect(200);
    expect(history.body.find((l: any) => l.id === loan.id).status).toBe('RETURNED');
    expect(await myFines('T2004')).toEqual([]);
    expect(await fines().isBlocked(userId.T2004)).toBe(false);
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
    const delayedCheck = new Date(Date.parse(loan.dueAt) + 26 * 3_600_000);
    await fines().refreshFines(delayedCheck);
    const stored = await app
      .get<Model<Fine>>(getModelToken(Fine.name))
      .findOne({ loanId: loan.id });
    expect(stored).toMatchObject({ amountEgp: 400, lateDays: 7 });
  });

  it('R12: an overdue (unreturned) item stays BORROWED, not available to others', async () => {
    const [glue] = (await http().get('/items?q=Hot Glue Gun')).body;
    expect(glue.status).toBe('BORROWED');
    const res = await http()
      .post('/requests')
      .set(as('T2004'))
      .send({ itemId: glue.id, startDate: '2099-01-01', endDate: '2099-01-02' });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('ITEM_UNAVAILABLE');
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
    await pay(fine.id, 'T2001').expect(403);
    await pay(fine.id, 'S1002').expect(403);
    await pay(fine.id, 'T2002').expect(403);
    expect(await fines().isBlocked(userId.S1002)).toBe(true);
  });

  it('R12: unknown or malformed fine id returns 404', async () => {
    await pay('000000000000000000000000', 'T2003').expect(404);
    await pay('nope', 'T2003').expect(404);
  });

  it('R12: a Finance Officer records the payment (without B05 amount/currency/date) and the borrower is unblocked immediately', async () => {
    const [fine] = await myFines('S1002');
    const fineModel = app.get<Model<Fine>>(getModelToken(Fine.name));
    await fineModel.collection.updateOne(
      { _id: new Types.ObjectId(fine.id) },
      { $set: { paidAmount: 100, paidCurrency: 'EGP' } },
    );
    const res = await pay(fine.id, 'T2003').expect(200);
    expect(res.body).toMatchObject({ paid: true });
    expect(res.body.paidAt).toBeDefined();
    expect(res.body.paidAmount).toBeUndefined();
    expect(res.body.paidCurrency).toBeUndefined();
    expect(await fines().isBlocked(userId.S1002)).toBe(false);
    await expect(fines().assertCanRequest(userId.S1002)).resolves.toBeUndefined();

    const note = await app
      .get<Model<Notification>>(getModelToken(Notification.name))
      .findOne({ userId: userId.S1002, type: 'FINE_PAID' });
    expect(note!.message).toMatch(/can make new borrow requests again/);

    await pay(fine.id, 'T2003').expect(409);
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
    await pay(unpaid.body[0].id, 'T2004').expect(200);
    expect(await fines().isBlocked(userId.S1002)).toBe(false);

    const desk = await http().get('/fines?status=paid').set(as('T2001')).expect(200);
    expect(desk.body.length).toBeGreaterThanOrEqual(2);
    await http().get('/fines').set(as('S1001')).expect(403);
    await http().get('/fines?status=whatever').set(as('T2003')).expect(400);
    await http().get('/fines/mine').expect(401);
  });

  it('R12: with two unpaid fines, paying one keeps the borrower blocked; paying both lifts the block', async () => {
    const a = await checkout('Tripod', 'T2005'); // maxBorrowDays 5
    const b = await checkout('Laser Distance Meter', 'T2005'); // maxBorrowDays 7
    await advance(8 * 24); // both late
    for (const loan of [a, b]) {
      await http().post(`/loans/${loan.id}/return`).set(as('T2001')).expect(200);
    }
    const owed = await myFines('T2005');
    expect(owed).toHaveLength(2);
    expect(owed.every((f: any) => f.paid === false)).toBe(true);

    const now = (await http().get('/demo/clock')).body.now as string;
    const start = now.slice(0, 10);
    const end = new Date(Date.parse(now) + 86_400_000).toISOString().slice(0, 10);
    const arduino = await itemId('Arduino Uno Kit');
    const ask = () =>
      http()
        .post('/requests')
        .set(as('T2005'))
        .send({ itemId: arduino, startDate: start, endDate: end });

    await pay(owed[0].id, 'T2003').expect(200);
    const stillBlocked = await ask();
    expect(stillBlocked.status).toBe(403);
    expect(stillBlocked.body.code).toBe('FINE_BLOCKED');
    expect(stillBlocked.body.message).toMatch(new RegExp(`fine of ${owed[1].amountEgp} EGP`));
    const note = await app
      .get<Model<Notification>>(getModelToken(Notification.name))
      .findOne({ userId: userId.T2005, type: 'FINE_PAID' });
    expect(note!.message).toMatch(/still have other unpaid fines/);

    await pay(owed[1].id, 'T2003').expect(200);
    const allowed = await ask();
    expect(allowed.status).toBe(201);
    expect(allowed.body).toMatchObject({ universityId: 'T2005', status: 'PENDING' });
  });
});

/* REVIEW (R12, R13): strong. Added: an on-time return is never fined; an overdue item stays
   BORROWED; with two unpaid fines, paying one keeps the borrower blocked. Also added: the Loan
   Desk must not check out to a fine-blocked borrower. That test FAILS (201 instead of 403):
   LoansService.checkout never consults FinesService. It is left failing on purpose, as an app
   defect. Changed: 4 tests added (3 pass, 1 expected failure). */
