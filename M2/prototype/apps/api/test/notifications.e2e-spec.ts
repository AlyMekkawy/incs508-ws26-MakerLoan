import { INestApplication } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import request from 'supertest';
import { Model } from 'mongoose';
import { User } from '../src/database/schemas';
import { ClockService } from '../src/clock/clock.service';
import { NotificationsService, NotificationType } from '../src/notifications/notifications.service';
import { closeApp, createApp, tokenFor } from './helpers';

describe('Notifications and simulated email inbox (R10, R11, P4-02)', () => {
  let app: INestApplication;
  let service: NotificationsService;
  let sara: string; // S1001 token
  let tarek: string; // T2005 token
  let desk: string;
  let saraId: string;
  const http = () => request(app.getHttpServer());
  const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
  const unread = async (t: string) =>
    (await http().get('/notifications/unread-count').set(auth(t)).expect(200)).body.count;

  beforeAll(async () => {
    app = await createApp();
    service = app.get(NotificationsService);
    sara = await tokenFor(app, 'S1001');
    tarek = await tokenFor(app, 'T2005');
    desk = await tokenFor(app, 'T2001');
    const users = app.get<Model<User>>(getModelToken(User.name));
    saraId = String((await users.findOne({ universityId: 'S1001' }))!._id);
  });
  afterAll(() => closeApp(app));
  afterEach(() => app.get(ClockService).reset());

  it('send() stores one in-app notification and one simulated email, visible only to that user', async () => {
    await service.send(saraId, 'TEST_PING', 'Hello Sara');

    const list = (await http().get('/notifications').set(auth(sara)).expect(200)).body;
    const mine = list.filter((n: any) => n.message === 'Hello Sara');
    expect(mine).toHaveLength(1);
    expect(mine[0]).toMatchObject({ type: 'TEST_PING', read: false });
    expect(mine[0].id).toBeDefined();

    const outbox = (await http().get('/outbox').set(auth(sara)).expect(200)).body;
    const emails = outbox.filter((e: any) => e.body === 'Hello Sara');
    expect(emails).toHaveLength(1);
    expect(emails[0].subject).toBe('MakerLoan: test ping');

    const other = await http().get('/notifications').set(auth(tarek)).expect(200);
    expect(other.body.some((n: any) => n.message === 'Hello Sara')).toBe(false);
    const otherOutbox = await http().get('/outbox').set(auth(tarek)).expect(200);
    expect(otherOutbox.body.some((e: any) => e.body === 'Hello Sara')).toBe(false);
  });

  it('R10: a real approve and deny by the Loan Desk reach the borrower bell and email inbox only', async () => {
    const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
    const ask = async (name: string) => {
      const item = (await http().get(`/items?q=${encodeURIComponent(name)}`)).body[0];
      return (
        await http()
          .post('/requests')
          .set(auth(tarek))
          .send({ itemId: item.id, startDate: day(1), endDate: day(2) })
          .expect(201)
      ).body.id;
    };
    const saraBefore = (await http().get('/notifications').set(auth(sara))).body.length;
    expect(await unread(tarek)).toBe(0);

    await http()
      .post(`/requests/${await ask('DSLR Camera')}/approve`)
      .set(auth(desk))
      .expect(201);
    await http()
      .post(`/requests/${await ask('Tripod')}/deny`)
      .set(auth(desk))
      .send({ reason: 'Reserved for a shoot' })
      .expect(201);

    const list = (await http().get('/notifications').set(auth(tarek)).expect(200)).body;
    const approved = list.find((n: any) => n.type === NotificationType.REQUEST_APPROVED);
    const denied = list.find((n: any) => n.type === NotificationType.REQUEST_DENIED);
    expect(approved.message).toMatch(/DSLR Camera was approved/);
    expect(denied.message).toMatch(/Tripod was denied: Reserved for a shoot/);
    expect(await unread(tarek)).toBe(2);

    const outbox = (await http().get('/outbox').set(auth(tarek)).expect(200)).body;
    expect(outbox.map((e: any) => e.subject).sort()).toEqual([
      'MakerLoan: borrow request approved',
      'MakerLoan: borrow request denied',
    ]);
    // nobody else was told
    expect((await http().get('/notifications').set(auth(sara))).body).toHaveLength(saraBefore);
  });

  it('marking read lowers the unread count; others cannot mark it; bad id and no token fail', async () => {
    const n = await service.send(saraId, 'TEST_PING', 'Mark me read');
    const before = await unread(sara);

    const res = await http().post(`/notifications/${n.id}/read`).set(auth(sara)).expect(200);
    expect(res.body).toMatchObject({ id: n.id, read: true });
    expect(await unread(sara)).toBe(before - 1);
    await http().post(`/notifications/${n.id}/read`).set(auth(sara)).expect(200); // idempotent
    expect(await unread(sara)).toBe(before - 1);

    const other = await service.send(saraId, 'TEST_PING', 'Not yours');
    await http().post(`/notifications/${other.id}/read`).set(auth(tarek)).expect(404);
    await http().post('/notifications/not-an-id/read').set(auth(sara)).expect(400);
    await http().get('/notifications').expect(401);
    await http().get('/outbox').expect(401);

    await http().post('/notifications/read-all').set(auth(sara)).expect(200);
    expect(await unread(sara)).toBe(0);
  });

  it('R11: a return reminder from the scheduler arrives in GET /notifications and GET /outbox', async () => {
    const items = await http().get('/items?q=Digital%20Caliper'); // maxBorrowDays 7
    await http()
      .post('/loans/checkout')
      .set(auth(desk))
      .send({ borrowerUniversityId: 'S1001', itemId: items.body[0].id })
      .expect(201);
    await http().post('/demo/advance-time').set(auth(sara)).send({ hours: 73 }).expect(200);

    const list = (await http().get('/notifications').set(auth(sara)).expect(200)).body;
    const reminders = list.filter(
      (n: any) => n.type === 'RETURN_REMINDER' && /Digital Caliper/.test(n.message),
    );
    expect(reminders).toHaveLength(1);
    expect(reminders[0].read).toBe(false);

    const outbox = (await http().get('/outbox').set(auth(sara)).expect(200)).body;
    const emails = outbox.filter((e: any) => /Digital Caliper/.test(e.body));
    expect(emails).toHaveLength(1);
    expect(emails[0].subject).toBe('MakerLoan: return reminder');
  });
});

/* REVIEW (R10, R11): the R10 test was LENIENT. It called NotificationsService.send() itself, so it
   passed even if approve/deny sent nothing. It now has the Loan Desk really approve and deny,
   then checks the borrower's bell, the email subjects and that nobody else was notified.
   Changed: 1 test rewritten. Passes. */
