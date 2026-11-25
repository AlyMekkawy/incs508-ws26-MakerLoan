import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { closeApp, createApp, tokenFor } from './helpers';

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

  it('R08: lets a borrower request an available item for a period not exceeding maxBorrowDays', async () => {
    const res = await http()
      .post('/requests')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ itemId: availableItem.id });

    expect(res.status).toBe(201);
    expect(res.body.status).toBe('PENDING');
    expect(res.body.universityId).toBe('S1001');
    expect(res.body.itemName).toBe('Arduino Uno Kit');
  });

  it('R08: rejects a request exceeding maxBorrowDays with 400', async () => {
    const startDate = new Date();
    // Exceed maxBorrowDays (14 days for Arduino)
    const tooLong = new Date(startDate.getTime() + 20 * 24 * 60 * 60 * 1000);

    const res = await http().post('/requests').set('Authorization', `Bearer ${studentToken}`).send({
      itemId: availableItem.id,
      startDate: startDate.toISOString(),
      endDate: tooLong.toISOString(),
    });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/exceeds the maximum borrow period/i);
  });

  it('R08: rejects a request whose start date is in the past with 400', async () => {
    const yesterday = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000);
    const res = await http()
      .post('/requests')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ itemId: availableItem.id, startDate: yesterday.toISOString() });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/cannot be in the past/i);
  });

  it('R10: Loan Desk approves request -> item becomes RESERVED and user is notified', async () => {
    // 1. Submit request
    const reqRes = await http()
      .post('/requests')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ itemId: availableItem.id });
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
      .send({ itemId: caliper.id });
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
