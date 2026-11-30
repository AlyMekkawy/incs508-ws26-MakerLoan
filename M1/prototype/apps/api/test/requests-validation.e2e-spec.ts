import { INestApplication } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import request from 'supertest';
import { BorrowRequest, Fine, User } from '../src/database/schemas';
import { ClockService } from '../src/clock/clock.service';
import { closeApp, createApp, tokenFor } from './helpers';

const DAY = 24 * 60 * 60 * 1000;
/** YYYY-MM-DD, `days` from today (UTC), the format the request form sends. */
const day = (days: number) => new Date(Date.now() + days * DAY).toISOString().slice(0, 10);

describe('P3-01 borrow request validation (R02, R08, R12, R15)', () => {
  let app: INestApplication;
  let student: string;
  let otherStudent: string;
  let desk: string;
  const items: Record<string, any> = {};

  const http = () => request(app.getHttpServer());
  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
  const post = (token: string, body: Record<string, unknown>) =>
    http().post('/requests').set(auth(token)).send(body);

  beforeAll(async () => {
    app = await createApp();
    student = await tokenFor(app, 'S1001');
    otherStudent = await tokenFor(app, 'T2005'); // staff ID with the default STUDENT role
    desk = await tokenFor(app, 'T2001');
    for (const name of ['Digital Caliper', 'Arduino Uno Kit', 'Tripod', 'Cordless Drill']) {
      items[name] = (await http().get(`/items?q=${encodeURIComponent(name)}`)).body[0];
    }
  });

  afterAll(() => closeApp(app));
  afterEach(() => app.get(ClockService).reset());

  it('R08: a request for exactly maxBorrowDays is accepted', async () => {
    const caliper = items['Digital Caliper'];
    expect(caliper.maxBorrowDays).toBe(7);
    const res = await post(student, {
      itemId: caliper.id,
      startDate: day(1),
      endDate: day(1 + 7),
    });
    expect(res.status).toBe(201);
    expect(res.body.status).toBe('PENDING');
  });

  it('R08: a request one day over maxBorrowDays is rejected with PERIOD_TOO_LONG', async () => {
    const caliper = items['Digital Caliper'];
    const res = await post(student, {
      itemId: caliper.id,
      startDate: day(1),
      endDate: day(1 + 8),
    });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('PERIOD_TOO_LONG');
    expect(res.body.message).toBe(
      'Requested period of 8 day(s) exceeds the maximum borrow period of 7 day(s) for Digital Caliper.',
    );
  });

  it('R08: a start date of today is accepted, a start date in the past is rejected with START_IN_PAST', async () => {
    const arduino = items['Arduino Uno Kit'];
    const today = await post(student, { itemId: arduino.id, startDate: day(0), endDate: day(3) });
    expect(today.status).toBe(201);

    const past = await post(student, { itemId: arduino.id, startDate: day(-1), endDate: day(3) });
    expect(past.status).toBe(400);
    expect(past.body.code).toBe('START_IN_PAST');
    expect(past.body.message).toBe('The start date cannot be in the past.');
  });

  it('R08: a RESERVED item is rejected with ITEM_UNAVAILABLE', async () => {
    const tripod = items['Tripod'];
    const created = await post(student, { itemId: tripod.id, startDate: day(1), endDate: day(2) });
    await http().post(`/requests/${created.body.id}/approve`).set(auth(desk)).expect(201);

    const res = await post(otherStudent, { itemId: tripod.id, startDate: day(1), endDate: day(2) });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('ITEM_UNAVAILABLE');
    expect(res.body.message).toBe('Tripod is not available (currently reserved).');
  });

  it('R08: a BORROWED item is rejected with ITEM_UNAVAILABLE; an unknown item id -> 404', async () => {
    const [meter] = (await http().get('/items?q=Digital Multimeter')).body;
    expect(meter.status).toBe('BORROWED'); // seeded overdue loan
    const res = await post(student, { itemId: meter.id, startDate: day(1), endDate: day(2) });
    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({
      code: 'ITEM_UNAVAILABLE',
      message: 'Digital Multimeter is not available (currently borrowed).',
    });
    await post(student, {
      itemId: '000000000000000000000000',
      startDate: day(1),
      endDate: day(2),
    }).expect(404);
  });

  it("R02: a university ID or user id sent in the body cannot make a request on someone else's behalf", async () => {
    const users = app.get<Model<User>>(getModelToken(User.name));
    const omar = await users.findOne({ universityId: 'S1002' });
    const [pi] = (await http().get('/items?q=Raspberry Pi')).body;
    const res = await post(student, {
      itemId: pi.id,
      startDate: day(1),
      endDate: day(2),
      universityId: 'S1002',
      userId: String(omar!._id),
    }).expect(201);
    expect(res.body.universityId).toBe('S1001');
    const stored = await app
      .get<Model<BorrowRequest>>(getModelToken(BorrowRequest.name))
      .findById(res.body.id);
    expect(stored!.universityId).toBe('S1001');
    expect(String(stored!.userId)).not.toBe(String(omar!._id));
  });

  it('R08: end before start, impossible dates, and non-string dates are rejected with INVALID_DATES', async () => {
    const caliper = items['Digital Caliper'];
    const backwards = await post(student, {
      itemId: caliper.id,
      startDate: day(3),
      endDate: day(2),
    });
    expect(backwards.status).toBe(400);
    expect(backwards.body).toMatchObject({
      code: 'INVALID_DATES',
      message: 'endDate must be after startDate.',
    });
    const garbage = await post(student, { itemId: caliper.id, startDate: 'not-a-date' });
    expect(garbage.body).toMatchObject({ code: 'INVALID_DATES', message: 'startDate is invalid.' });
    const feb30 = await post(student, { itemId: caliper.id, startDate: '2026-02-30' });
    expect(feb30.status).toBe(400);
    expect(feb30.body.code).toBe('INVALID_DATES');
    const boolDate = await post(student, { itemId: caliper.id, startDate: true as any });
    expect(boolDate.status).toBe(400);
    expect(boolDate.body.code).toBe('INVALID_DATES');
    const noItem = await post(student, { startDate: day(1) });
    expect(noItem.status).toBe(400);
    expect(noItem.body.code).toBe('INVALID_ITEM');
  });

  it('R12: a borrower with an unpaid fine is rejected with FINE_BLOCKED', async () => {
    const users = app.get<Model<User>>(getModelToken(User.name));
    const fines = app.get<Model<Fine>>(getModelToken(Fine.name));
    const tarek = await users.findOne({ universityId: 'T2005' });
    const fine = await fines.create({
      loanId: new Types.ObjectId(),
      borrowerId: tarek!._id,
      amountEgp: 100,
      lateDays: 1,
    });
    try {
      const res = await post(otherStudent, {
        itemId: items['Digital Caliper'].id,
        startDate: day(1),
        endDate: day(2),
      });
      expect(res.status).toBe(403);
      expect(res.body.code).toBe('FINE_BLOCKED');
      expect(res.body.message).toMatch(/unpaid overdue fine of 100 EGP/);
    } finally {
      await fines.deleteOne({ _id: fine._id });
    }
  });

  it('R12: an overdue loan blocks new requests immediately even before the 1-minute cron ticks', async () => {
    const loan = await http()
      .post('/loans/checkout')
      .set(auth(desk))
      .send({ borrowerUniversityId: 'T2005', itemId: items['Arduino Uno Kit'].id })
      .expect(201);
    app.get(ClockService).advanceHours(15 * 24); // past 14-day maxBorrowDays without /demo/advance-time
    const blocked = await post(otherStudent, {
      itemId: items['Digital Caliper'].id,
      startDate: day(15),
      endDate: day(16),
    });
    expect(blocked.status).toBe(403);
    expect(blocked.body.code).toBe('FINE_BLOCKED');

    // Clean up loan and fine so subsequent tests are unaffected
    await http().post(`/loans/${loan.body.id}/return`).set(auth(desk)).expect(200);
    const fine = await app
      .get<Model<Fine>>(getModelToken(Fine.name))
      .findOne({ loanId: loan.body.id });
    if (fine) await app.get<Model<Fine>>(getModelToken(Fine.name)).deleteOne({ _id: fine._id });
  });

  it('R08: each rejection reason has a distinct code and message', async () => {
    const caliper = items['Digital Caliper'];
    const responses = await Promise.all([
      post(student, { itemId: caliper.id, startDate: day(1), endDate: day(20) }),
      post(student, { itemId: caliper.id, startDate: day(-2), endDate: day(1) }),
      post(otherStudent, { itemId: items['Tripod'].id, startDate: day(1), endDate: day(2) }),
      post(student, { itemId: items['Cordless Drill'].id, startDate: day(1), endDate: day(2) }),
    ]);
    const codes = responses.map((r) => r.body.code);
    expect(codes).toEqual([
      'PERIOD_TOO_LONG',
      'START_IN_PAST',
      'ITEM_UNAVAILABLE',
      'SAFETY_TRAINING_REQUIRED',
    ]);
    expect(new Set(responses.map((r) => r.body.message)).size).toBe(responses.length);
  });

  it('R02: universityId is stored on every request', async () => {
    await post(otherStudent, {
      itemId: items['Arduino Uno Kit'].id,
      startDate: day(1),
      endDate: day(2),
    }).expect(201);

    const stored = await app
      .get<Model<BorrowRequest>>(getModelToken(BorrowRequest.name))
      .find()
      .populate<{ userId: User }>('userId', 'universityId');
    expect(stored.length).toBeGreaterThanOrEqual(4);
    for (const r of stored) {
      expect(r.universityId).toBeTruthy();
      expect(r.universityId).toBe(r.userId.universityId);
    }

    const all = (await http().get('/requests').set(auth(desk))).body;
    expect(all.length).toBe(stored.length);
    expect(all.every((r: any) => r.universityId === 'S1001' || r.universityId === 'T2005')).toBe(
      true,
    );
  });

  it("R08: GET /requests/mine returns only the caller's requests", async () => {
    const mine = (await http().get('/requests/mine').set(auth(student))).body;
    expect(mine.length).toBeGreaterThanOrEqual(3);
    expect(mine.every((r: any) => r.universityId === 'S1001')).toBe(true);

    const theirs = (await http().get('/requests/mine').set(auth(otherStudent))).body;
    expect(theirs.length).toBe(1);
    expect(theirs[0].universityId).toBe('T2005');
  });

  it('R08: POST /requests needs a signed-in user (401)', async () => {
    await http().post('/requests').send({ itemId: items['Tripod'].id }).expect(401);
  });
});

/* REVIEW (R02, R08, R12, R15): strong. Missing cases added: requesting a BORROWED item
   (ITEM_UNAVAILABLE), unknown item 404, and a body that names another user (universityId/userId)
   cannot request on their behalf. Changed: 2 tests added. All pass. */
