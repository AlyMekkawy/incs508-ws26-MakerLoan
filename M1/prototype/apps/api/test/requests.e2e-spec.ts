import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { closeApp, createApp, tokenFor } from './helpers';

const day = (offset: number) =>
  new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

describe('Borrow Requests API (R08, R10)', () => {
  let app: INestApplication;
  let studentToken: string;
  let deskToken: string;
  let availableItem: any;

  beforeAll(async () => {
    app = await createApp();
    studentToken = await tokenFor(app, 'S1001');
    deskToken = await tokenFor(app, 'T2001');

    const http = () => request(app.getHttpServer());
    const [item] = (await http().get('/items?q=Arduino Uno Kit')).body;
    availableItem = item;
  });

  afterAll(() => closeApp(app));

  const http = () => request(app.getHttpServer());

  it.each([
    {},
    { startDate: day(0) },
    { endDate: day(1) },
    { startDate: new Date().toISOString(), endDate: day(1) },
    { startDate: day(0), endDate: new Date().toISOString() },
  ])('rejects a missing or non-calendar borrow period %j', async (period) => {
    const response = await http()
      .post('/requests')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ itemId: availableItem.id, ...period })
      .expect(400);
    expect(response.body.code).toBe('INVALID_DATES');
  });

  it('R08: lets a borrower request an available item for a period not exceeding maxBorrowDays', async () => {
    const res = await http()
      .post('/requests')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ itemId: availableItem.id, startDate: day(0), endDate: day(1) });

    expect(res.status).toBe(201);
    expect(res.body.status).toBe('PENDING');
    expect(res.body.universityId).toBe('S1001');
    expect(res.body.itemName).toBe('Arduino Uno Kit');
  });

  it('R08: rejects a request exceeding maxBorrowDays with 400', async () => {
    const res = await http()
      .post('/requests')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        itemId: availableItem.id,
        startDate: day(0),
        endDate: day(20),
      });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/exceeds the maximum borrow period/i);
  });

  it('R08: rejects a request whose start date is in the past with 400', async () => {
    const res = await http()
      .post('/requests')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ itemId: availableItem.id, startDate: day(-2), endDate: day(1) });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/cannot be in the past/i);
  });

  it('R10: Loan Desk approves request -> item becomes RESERVED and user is notified', async () => {
    // 1. Submit request
    const reqRes = await http()
      .post('/requests')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ itemId: availableItem.id, startDate: day(0), endDate: day(1) });
    const requestId = reqRes.body.id;

    // 2. Approve
    const approveRes = await http()
      .post(`/requests/${requestId}/approve`)
      .set('Authorization', `Bearer ${deskToken}`);
    expect(approveRes.status).toBe(201);
    expect(approveRes.body.status).toBe('APPROVED');

    // 3. Item is now RESERVED
    const itemRes = await http().get(`/items/${availableItem.id}`);
    expect(itemRes.body.status).toBe('RESERVED');

    // 4. Notification was sent
    const notifRes = await http()
      .get('/notifications')
      .set('Authorization', `Bearer ${studentToken}`);
    expect(notifRes.body.some((n: any) => n.type === 'REQUEST_APPROVED')).toBe(true);
  });

  it('R10: Loan Desk denies request -> borrower is notified of the decision and reason', async () => {
    // Submit request for Digital Caliper (available)
    const [caliper] = (await http().get('/items?q=Digital Caliper')).body;
    const reqRes = await http()
      .post('/requests')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ itemId: caliper.id, startDate: day(0), endDate: day(1) });
    const requestId = reqRes.body.id;

    // Deny with reason
    const denyRes = await http()
      .post(`/requests/${requestId}/deny`)
      .set('Authorization', `Bearer ${deskToken}`)
      .send({ reason: 'Maintenance scheduled' });
    expect(denyRes.status).toBe(201);
    expect(denyRes.body.status).toBe('DENIED');
    expect(denyRes.body.decisionReason).toBe('Maintenance scheduled');

    // Item remains AVAILABLE
    const itemRes = await http().get(`/items/${caliper.id}`);
    expect(itemRes.body.status).toBe('AVAILABLE');

    // Notification contains reason
    const notifRes = await http()
      .get('/notifications')
      .set('Authorization', `Bearer ${studentToken}`);
    const deniedNotif = notifRes.body.find((n: any) => n.type === 'REQUEST_DENIED');
    expect(deniedNotif).toBeDefined();
    expect(deniedNotif.message).toContain('Maintenance scheduled');
  });
});

/* REVIEW (R08, R10): adequate smoke coverage; the detailed cases are in requests-validation and
   requests-decisions. No changes. Passes. */
