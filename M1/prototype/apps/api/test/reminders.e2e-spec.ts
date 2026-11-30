import { INestApplication } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import request from 'supertest';
import { Model } from 'mongoose';
import { EmailOutbox, Notification, User } from '../src/database/schemas';
import { ClockService } from '../src/clock/clock.service';
import { closeApp, createApp, tokenFor } from './helpers';

describe('Return reminders and demo clock (R11, P3-05)', () => {
  let app: INestApplication;
  let desk: string;
  let student: string;
  let saraId: string;
  const http = () => request(app.getHttpServer());
  const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
  const itemId = async (name: string) =>
    (await http().get(`/items?q=${encodeURIComponent(name)}`)).body[0].id;
  const checkout = async (name: string) =>
    (
      await http()
        .post('/loans/checkout')
        .set(auth(desk))
        .send({ borrowerUniversityId: 'S1001', itemId: await itemId(name) })
        .expect(201)
    ).body;
  const advance = (hours: number) =>
    http().post('/demo/advance-time').set(auth(student)).send({ hours }).expect(200);
  /** Reminders Sara received for one item, as in-app notifications and simulated emails. */
  const remindersFor = async (itemName: string) => {
    const filter = { userId: saraId, type: 'RETURN_REMINDER', message: new RegExp(itemName) };
    const inApp = await app.get<Model<Notification>>(getModelToken(Notification.name)).find(filter);
    const emails = await app
      .get<Model<EmailOutbox>>(getModelToken(EmailOutbox.name))
      .find({ toUserId: saraId, body: new RegExp(itemName) });
    return { inApp: inApp.map((n) => n.message), emails: emails.length };
  };

  beforeAll(async () => {
    app = await createApp();
    desk = await tokenFor(app, 'T2001');
    student = await tokenFor(app, 'S1001');
    const safety = await tokenFor(app, 'T2002');
    const users = app.get<Model<User>>(getModelToken(User.name));
    saraId = String((await users.findOne({ universityId: 'S1001' }))!._id);

    // S1001 (Sara) needs safety training on 'Cordless Drill' so the reminder
    // test for a 3-day loan (R11) can check out that item without a 403.
    // The seed only pre-trains Sara on 'Laser Cutter 60W'.
    const drillId = (await request(app.getHttpServer()).get('/items?q=Cordless+Drill')).body[0].id;
    // No guard: a missing drill or a failed recording must fail the setup loudly.
    await request(app.getHttpServer())
      .post('/safety-trainings')
      .set('Authorization', `Bearer ${safety}`)
      .send({ universityId: 'S1001', itemId: drillId })
      .expect(201);
  });
  afterAll(() => closeApp(app));
  afterEach(() => app.get(ClockService).reset());

  it('R11: advancing the demo clock gives exactly one 4-day and one 12-hour reminder per loan', async () => {
    const loan = await checkout('Digital Caliper'); // maxBorrowDays 7
    expect((await remindersFor('Digital Caliper')).inApp).toHaveLength(0);

    await advance(71); // 3 days 23 h: 4 days 1 h before the deadline
    expect((await remindersFor('Digital Caliper')).inApp).toHaveLength(0);

    await advance(2); // now 3 days 23 h before the deadline
    let got = await remindersFor('Digital Caliper');
    expect(got.inApp).toHaveLength(1);
    expect(got.inApp[0]).toMatch(/due back in 4 days/);
    expect(got.emails).toBe(1); // simulated email inbox too

    await advance(1);
    await advance(1);
    expect((await remindersFor('Digital Caliper')).inApp).toHaveLength(1); // no duplicate

    await advance(82); // 157 h in: 11 h before the deadline
    got = await remindersFor('Digital Caliper');
    expect(got.inApp).toHaveLength(2);
    expect(got.inApp[1]).toMatch(/due back in 12 hours/);

    await advance(5);
    expect((await remindersFor('Digital Caliper')).inApp).toHaveLength(2);

    const loans = await http().get('/loans?borrowerUniversityId=S1001').set(auth(desk));
    const saved = loans.body.find((l: any) => l.id === loan.id);
    expect(saved.remindersSent.sort()).toEqual(['12H', '4D']);
  });

  it('R11: no reminder after the item is returned', async () => {
    const loan = await checkout('Laser Distance Meter'); // maxBorrowDays 7
    await http().post(`/loans/${loan.id}/return`).set(auth(desk)).expect(200);
    await advance(7 * 24 - 1);
    expect((await remindersFor('Laser Distance Meter')).inApp).toHaveLength(0);
  });

  it('R11: a loan shorter than 4 days gets only the 12-hour reminder', async () => {
    await checkout('Cordless Drill'); // maxBorrowDays 3
    await advance(3 * 24 - 11); // 11 h before the deadline
    const got = await remindersFor('Cordless Drill');
    expect(got.inApp).toHaveLength(1);
    expect(got.inApp[0]).toMatch(/12 hours/);
  });

  it('R11: a loan picked up from an approved request is reminded 12 h before its own deadline, to the borrower only', async () => {
    const tarek = await tokenFor(app, 'T2005'); // staff ID with the default STUDENT role
    const users = app.get<Model<User>>(getModelToken(User.name));
    const tarekId = String((await users.findOne({ universityId: 'T2005' }))!._id);
    const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
    const camera = await itemId('DSLR Camera');

    const req = await http()
      .post('/requests')
      .set(auth(tarek))
      .send({ itemId: camera, startDate: day(1), endDate: day(3) })
      .expect(201);
    await http().post(`/requests/${req.body.id}/approve`).set(auth(desk)).expect(201);
    await advance(24); // now inside the approved period
    const loan = (
      await http()
        .post('/loans/checkout')
        .set(auth(desk))
        .send({ borrowerUniversityId: 'T2005', itemId: camera, requestId: req.body.id })
        .expect(201)
    ).body;
    expect(loan.dueAt).toBe(req.body.endDate); // due at the end of the approved period

    const tarekReminders = () =>
      app
        .get<Model<Notification>>(getModelToken(Notification.name))
        .find({ userId: tarekId, type: 'RETURN_REMINDER', message: /DSLR Camera/ });
    const now = Date.parse((await http().get('/demo/clock')).body.now);
    const hoursLeft = (Date.parse(loan.dueAt) - now) / 3_600_000;
    expect(hoursLeft).toBeGreaterThan(13);

    await advance(hoursLeft - 12.5); // 12.5 h before the deadline
    expect(await tarekReminders()).toHaveLength(0); // inside the 4-day window at pickup: no 4-day one
    await advance(1); // 11.5 h before the deadline
    const got = await tarekReminders();
    expect(got).toHaveLength(1);
    expect(got[0].message).toMatch(/12 hours/);
    expect((await remindersFor('DSLR Camera')).inApp).toHaveLength(0); // Sara got nothing
  });

  it('P3-05: demo clock moves and resets; bad input is refused; it needs sign-in', async () => {
    const before = Date.parse((await http().get('/demo/clock').expect(200)).body.now);
    const res = await advance(48);
    expect(res.body.offsetHours).toBe(48);
    expect(Date.parse(res.body.now) - before).toBeGreaterThanOrEqual(48 * 3600 * 1000);
    await http().post('/demo/reset-time').set(auth(student)).expect(200);
    expect((await http().get('/demo/clock')).body.offsetHours).toBe(0);

    for (const hours of [0, -5, 'abc', undefined]) {
      await http().post('/demo/advance-time').set(auth(student)).send({ hours }).expect(400);
    }
    await http().post('/demo/advance-time').send({ hours: 1 }).expect(401);
  });

  it('P3-05: demo endpoints are disabled when NODE_ENV=production', async () => {
    const old = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      await http().post('/demo/advance-time').set(auth(student)).send({ hours: 1 }).expect(404);
      await http().post('/demo/reset-time').set(auth(student)).expect(404);
      expect((await http().get('/demo/clock')).body.enabled).toBe(false);
    } finally {
      process.env.NODE_ENV = old;
    }
  });
});

/* REVIEW (R11): strong (offsets, no duplicates, short loans, returned loans). Added: a loan
   picked up from an approved request is reminded 12 h before its own deadline, to the borrower
   only. Changed: 1 test added. Passes. */
