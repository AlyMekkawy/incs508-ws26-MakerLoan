import { INestApplication } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import request from 'supertest';
import { Model } from 'mongoose';
import { BorrowRequest, User } from '../src/database/schemas';
import { ItemsService } from '../src/items/items.service';
import { ClockService } from '../src/clock/clock.service';
import { ItemStatus } from '../src/database/enums';
import { closeApp, createApp, tokenFor } from './helpers';

describe('Loans API (R05, R02, SRS 5.2/5.5)', () => {
  let app: INestApplication;
  let desk: string;
  let safety: string;
  const http = () => request(app.getHttpServer());
  const itemId = async (name: string) =>
    (await http().get(`/items?q=${encodeURIComponent(name)}`)).body[0].id;
  const checkout = (body: object, token = desk) =>
    http().post('/loans/checkout').set('Authorization', `Bearer ${token}`).send(body);

  beforeAll(async () => {
    app = await createApp();
    desk = await tokenFor(app, 'T2001');
    safety = await tokenFor(app, 'T2002');
  });
  afterAll(() => closeApp(app));

  it('R05: check-out then return flips BORROWED -> AVAILABLE and keeps loan history', async () => {
    const id = await itemId('Arduino Uno Kit');
    const out = await checkout({ borrowerUniversityId: 'S1001', itemId: id }).expect(201);
    expect(out.body).toMatchObject({
      borrowerUniversityId: 'S1001', // R02
      status: 'ACTIVE',
      itemName: 'Arduino Uno Kit',
    });
    // maxBorrowDays = 14
    const days = (Date.parse(out.body.dueAt) - Date.parse(out.body.checkedOutAt)) / 86400000;
    expect(days).toBeCloseTo(14);
    expect((await http().get(`/items/${id}`)).body.status).toBe('BORROWED');

    const ret = await http()
      .post(`/loans/${out.body.id}/return`)
      .set('Authorization', `Bearer ${desk}`)
      .expect(200);
    expect(ret.body.status).toBe('RETURNED');
    expect(ret.body.returnedAt).toBeDefined();
    expect((await http().get(`/items/${id}`)).body.status).toBe('AVAILABLE');

    const history = await http()
      .get('/loans?borrowerUniversityId=S1001')
      .set('Authorization', `Bearer ${desk}`)
      .expect(200);
    expect(history.body.some((l: any) => l.id === out.body.id && l.status === 'RETURNED')).toBe(
      true,
    );
  });

  it('R05: unknown university ID, already-borrowed item and double return fail clearly', async () => {
    const id = await itemId('Tripod');
    const res = await checkout({ borrowerUniversityId: 'NOPE', itemId: id }).expect(404);
    expect(res.body.message).toMatch(/NOPE/);
    const out = await checkout({ borrowerUniversityId: 'S1001', itemId: id }).expect(201);
    const again = await checkout({ borrowerUniversityId: 'S1002', itemId: id }).expect(409);
    expect(again.body.message).toMatch(/already borrowed/);
    const returns = await Promise.all(
      [1, 2].map(() =>
        http().post(`/loans/${out.body.id}/return`).set('Authorization', `Bearer ${desk}`),
      ),
    );
    expect(returns.map((response) => response.status).sort()).toEqual([200, 409]);
    await checkout({}).expect(400);
  });

  it('R02/R05: check-out typed as " s1001 " is recorded against the canonical university ID', async () => {
    const id = await itemId('Raspberry Pi 5 Kit');
    const out = await checkout({ borrowerUniversityId: ' s1001 ', itemId: id }).expect(201);
    expect(out.body.borrowerUniversityId).toBe('S1001');
    const mine = await http()
      .get('/loans?borrowerUniversityId=S1001&status=ACTIVE')
      .set('Authorization', `Bearer ${desk}`)
      .expect(200);
    expect(mine.body.map((l: any) => l.id)).toContain(out.body.id);
    await http()
      .post(`/loans/${out.body.id}/return`)
      .set('Authorization', `Bearer ${desk}`)
      .expect(200);
  });

  it('R05: returning an OVERDUE loan puts the item back to AVAILABLE', async () => {
    const overdue = await http()
      .get('/loans?status=OVERDUE&borrowerUniversityId=S1002')
      .set('Authorization', `Bearer ${desk}`)
      .expect(200);
    expect(overdue.body).toHaveLength(1); // seeded multimeter loan
    const loan = overdue.body[0];
    expect((await http().get(`/items/${loan.itemId}`)).body.status).toBe('BORROWED');

    const ret = await http()
      .post(`/loans/${loan.id}/return`)
      .set('Authorization', `Bearer ${desk}`)
      .expect(200);
    expect(ret.body.status).toBe('RETURNED');
    expect((await http().get(`/items/${loan.itemId}`)).body.status).toBe('AVAILABLE');
  });

  it('R05: returning an unknown or malformed loan id -> 404', async () => {
    for (const id of ['000000000000000000000000', 'not-an-id']) {
      await http().post(`/loans/${id}/return`).set('Authorization', `Bearer ${desk}`).expect(404);
    }
  });

  it('R03: non-desk roles cannot check out, return or list loans', async () => {
    const id = await itemId('DSLR Camera');
    for (const uid of ['S1001', 'T2002', 'T2003']) {
      const t = await tokenFor(app, uid);
      await checkout({ borrowerUniversityId: 'S1001', itemId: id }, t).expect(403);
      await http().get('/loans').set('Authorization', `Bearer ${t}`).expect(403);
    }
  });

  it('R05: a RESERVED item goes only to the borrower with the approved request', async () => {
    const id = await itemId('Precision Screwdriver Set');
    const users = app.get<Model<User>>(getModelToken(User.name));
    const sara = await users.findOne({ universityId: 'S1001' });
    const end = new Date(Date.now() + 2 * 86400000);
    const req = await app.get<Model<BorrowRequest>>(getModelToken(BorrowRequest.name)).create({
      itemId: id,
      userId: sara!._id,
      universityId: 'S1001',
      startDate: new Date(),
      endDate: end,
      status: 'APPROVED',
    });
    await app.get(ItemsService).setStatus(id, ItemStatus.RESERVED);

    await checkout({ borrowerUniversityId: 'S1002', itemId: id }).expect(409);
    const out = await checkout({ borrowerUniversityId: 'S1001', itemId: id }).expect(201);
    expect(out.body.requestId).toBe(String(req._id));
    expect(Date.parse(out.body.dueAt)).toBe(end.getTime());
    const after = await app
      .get<Model<BorrowRequest>>(getModelToken(BorrowRequest.name))
      .findById(req._id);
    expect(after!.status).toBe('FULFILLED');
  });

  it('SRS 5.2/5.5: direct checkout of safety-required item is rejected (403) until trained', async () => {
    const drillId = await itemId('Cordless Drill');
    const denied = await checkout({ borrowerUniversityId: 'S1001', itemId: drillId }).expect(403);
    expect(denied.body.message).toMatch(/safety briefing required/i);
    expect((await http().get(`/items/${drillId}`)).body.status).toBe('AVAILABLE');

    await http()
      .post('/safety-trainings')
      .set('Authorization', `Bearer ${safety}`)
      .send({ universityId: 'S1001', itemId: drillId })
      .expect(201);

    const out = await checkout({ borrowerUniversityId: 'S1001', itemId: drillId }).expect(201);
    expect(out.body.status).toBe('ACTIVE');
    expect((await http().get(`/items/${drillId}`)).body.status).toBe('BORROWED');
  });

  it('enforces the pickup window and releases an uncollected reservation at expiry', async () => {
    const clock = app.get(ClockService);
    const time = jest.spyOn(clock, 'now').mockReturnValue(new Date('2030-03-01T00:00:00Z'));
    try {
      const id = await itemId('Tripod');
      await http()
        .post('/auth/register')
        .send({
          universityId: 'S7001',
          idType: 'STUDENT_ID',
          name: 'Pickup Test',
          email: 's7001@uni.example',
          password: 'password123',
        })
        .expect(201);
      const student = await tokenFor(app, 'S7001');
      const reservation = await http()
        .post('/requests')
        .set('Authorization', `Bearer ${student}`)
        .send({ itemId: id, startDate: '2030-03-02', endDate: '2030-03-03' })
        .expect(201);
      await http()
        .post(`/requests/${reservation.body.id}/approve`)
        .set('Authorization', `Bearer ${desk}`)
        .expect(201);
      const pickup = { borrowerUniversityId: 'S7001', itemId: id, requestId: reservation.body.id };
      await checkout(pickup).expect(409);
      expect((await http().get(`/items/${id}`)).body.status).toBe('RESERVED');
      time.mockReturnValue(new Date('2030-03-03T00:00:00Z'));
      await checkout(pickup).expect(409);
      expect((await http().get(`/items/${id}`)).body.status).toBe('AVAILABLE');
      const history = await http()
        .get('/requests/mine')
        .set('Authorization', `Bearer ${student}`)
        .expect(200);
      expect(history.body).toContainEqual(
        expect.objectContaining({ id: reservation.body.id, status: 'EXPIRED' }),
      );
    } finally {
      time.mockRestore();
    }
  });
});

/* REVIEW (R05, R02): good. The RESERVED-pickup test writes the approved request straight to the DB
   (kept; story.e2e-spec.ts now does the same flow via HTTP only). Added: a lowercase/padded
   borrower ID is stored canonically, returning an OVERDUE loan frees the item, unknown/malformed
   loan id 404. Changed: 3 tests added. All pass. */
