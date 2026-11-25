import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { closeApp, createApp, tokenFor } from './helpers';

const DAY = 24 * 60 * 60 * 1000;
const day = (days: number) => new Date(Date.now() + days * DAY).toISOString().slice(0, 10);

describe('P3-03 approve / deny / cancel borrow requests (R10)', () => {
  let app: INestApplication;
  let student: string;
  let desk: string;
  let admin: string;
  const items: Record<string, any> = {};

  const http = () => request(app.getHttpServer());
  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
  const itemStatus = async (id: string) => (await http().get(`/items/${id}`)).body.status;
  const submit = async (itemName: string) => {
    const res = await http()
      .post('/requests')
      .set(auth(student))
      .send({ itemId: items[itemName].id, startDate: day(1), endDate: day(2) })
      .expect(201);
    return res.body.id as string;
  };
  const notifications = async () =>
    (await http().get('/notifications').set(auth(student))).body as any[];

  beforeAll(async () => {
    app = await createApp();
    student = await tokenFor(app, 'S1001');
    desk = await tokenFor(app, 'T2001');
    admin = await tokenFor(app, 'T2004');
    for (const name of ['Precision Screwdriver Set', 'Tripod', 'DSLR Camera', 'Hot Glue Gun']) {
      items[name] = (await http().get(`/items?q=${encodeURIComponent(name)}`)).body[0];
    }
  });

  afterAll(() => closeApp(app));

  it('R10: students get 403 on GET /requests, approve, deny and cancel', async () => {
    const id = await submit('Precision Screwdriver Set');
    await http().get('/requests?status=PENDING').set(auth(student)).expect(403);
    await http().post(`/requests/${id}/approve`).set(auth(student)).expect(403);
    await http().post(`/requests/${id}/deny`).set(auth(student)).send({ reason: 'x' }).expect(403);
    await http().post(`/requests/${id}/cancel`).set(auth(student)).expect(403);
    // ...and nothing changed
    const [mine] = (await http().get('/requests/mine').set(auth(student))).body;
    expect(mine).toMatchObject({ id, status: 'PENDING' });
  });

  it('R10: GET /requests?status=PENDING lists only pending requests with universityId', async () => {
    const res = await http().get('/requests?status=PENDING').set(auth(desk)).expect(200);
    expect(res.body.length).toBeGreaterThan(0);
    for (const r of res.body) {
      expect(r.status).toBe('PENDING');
      expect(r.universityId).toBe('S1001');
      expect(r.itemName).toBeTruthy();
      expect(r.startDate && r.endDate).toBeTruthy();
    }
    await http().get('/requests?status=NOPE').set(auth(desk)).expect(400);
  });

  it('R10: approve sets request APPROVED, item RESERVED and notifies the borrower', async () => {
    const id = await submit('Tripod');
    const res = await http().post(`/requests/${id}/approve`).set(auth(desk)).expect(201);
    expect(res.body.status).toBe('APPROVED');
    expect(await itemStatus(items['Tripod'].id)).toBe('RESERVED');
    const note = (await notifications()).find((n) => n.type === 'REQUEST_APPROVED');
    expect(note.message).toContain('Tripod');
  });

  it('R10: deny sets DENIED with the reason and notifies the borrower', async () => {
    const id = await submit('DSLR Camera');
    const res = await http()
      .post(`/requests/${id}/deny`)
      .set(auth(desk))
      .send({ reason: 'Booked for a workshop' })
      .expect(201);
    expect(res.body).toMatchObject({ status: 'DENIED', decisionReason: 'Booked for a workshop' });
    expect(await itemStatus(items['DSLR Camera'].id)).toBe('AVAILABLE');
    const note = (await notifications()).find((n) => n.type === 'REQUEST_DENIED');
    expect(note.message).toContain('Booked for a workshop');
  });

  it('R10: deny without a reason is rejected with 400', async () => {
    const id = await submit('Hot Glue Gun');
    for (const body of [{}, { reason: '' }, { reason: '   ' }]) {
      const res = await http().post(`/requests/${id}/deny`).set(auth(desk)).send(body);
      expect(res.status).toBe(400);
      expect(res.body.message).toBe('A reason is required to deny a request.');
    }
  });

  it('R10: decisions are final — approving or denying a decided request returns 409', async () => {
    const pending = (await http().get('/requests?status=PENDING').set(auth(desk))).body;
    const glue = pending.find((r: any) => r.itemName === 'Hot Glue Gun');
    await http().post(`/requests/${glue.id}/approve`).set(auth(desk)).expect(201);

    const again = await http().post(`/requests/${glue.id}/approve`).set(auth(desk));
    expect(again.status).toBe(409);
    expect(again.body.message).toBe('Request is already approved. Decisions are final.');
    const deny = await http()
      .post(`/requests/${glue.id}/deny`)
      .set(auth(desk))
      .send({ reason: 'changed my mind' });
    expect(deny.status).toBe(409);

    const denied = (await http().get('/requests?status=DENIED').set(auth(desk))).body[0];
    await http().post(`/requests/${denied.id}/approve`).set(auth(desk)).expect(409);
    expect(await itemStatus(items['DSLR Camera'].id)).toBe('AVAILABLE');
  });

  it('R10: Loan Desk cancels an approved request nobody picked up -> CANCELLED, item AVAILABLE', async () => {
    const approved = (await http().get('/requests?status=APPROVED').set(auth(desk))).body;
    const tripod = approved.find((r: any) => r.itemName === 'Tripod');
    expect(await itemStatus(items['Tripod'].id)).toBe('RESERVED');

    const res = await http().post(`/requests/${tripod.id}/cancel`).set(auth(desk)).expect(201);
    expect(res.body.status).toBe('CANCELLED');
    expect(await itemStatus(items['Tripod'].id)).toBe('AVAILABLE');
    expect((await notifications()).some((n) => n.type === 'REQUEST_CANCELLED')).toBe(true);

    // The item can be requested again straight away
    await submit('Tripod');
  });

  it('R10: IT Admin may also cancel; a pending, denied or cancelled request cannot be cancelled (409)', async () => {
    const all = (await http().get('/requests').set(auth(desk))).body;
    for (const status of ['PENDING', 'DENIED', 'CANCELLED']) {
      const r = all.find((x: any) => x.status === status);
      const res = await http().post(`/requests/${r.id}/cancel`).set(auth(desk));
      expect(res.status).toBe(409);
      expect(res.body.message).toMatch(/only an approved request that was not picked up/i);
    }
    const glue = all.find((x: any) => x.status === 'APPROVED' && x.itemName === 'Hot Glue Gun');
    await http().post(`/requests/${glue.id}/cancel`).set(auth(admin)).expect(201);
    expect(await itemStatus(items['Hot Glue Gun'].id)).toBe('AVAILABLE');
  });
});
