import { INestApplication } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import request from 'supertest';
import { Model } from 'mongoose';
import { BorrowRequest, User } from '../src/database/schemas';
import { ItemsService } from '../src/items/items.service';
import { ItemStatus } from '../src/database/enums';
import { closeApp, createApp, tokenFor } from './helpers';

describe('Loans API (R05, R02)', () => {
  let app: INestApplication;
  let desk: string;
  const http = () => request(app.getHttpServer());
  const itemId = async (name: string) =>
    (await http().get(`/items?q=${encodeURIComponent(name)}`)).body[0].id;
  const checkout = (body: object, token = desk) =>
    http().post('/loans/checkout').set('Authorization', `Bearer ${token}`).send(body);

  beforeAll(async () => {
    app = await createApp();
    desk = await tokenFor(app, 'T2001');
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
    await http().post(`/loans/${out.body.id}/return`).set('Authorization', `Bearer ${desk}`);
    await http()
      .post(`/loans/${out.body.id}/return`)
      .set('Authorization', `Bearer ${desk}`)
      .expect(409);
    await checkout({}).expect(400);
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
    const id = await itemId('Jigsaw');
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
    await app.get(ItemsService).setStatus(id, ItemStatus.RESERVED); // what approval does (Member 2)

    await checkout({ borrowerUniversityId: 'S1002', itemId: id }).expect(409);
    const out = await checkout({ borrowerUniversityId: 'S1001', itemId: id }).expect(201);
    expect(out.body.requestId).toBe(String(req._id));
    expect(Date.parse(out.body.dueAt)).toBe(end.getTime());
    const after = await app
      .get<Model<BorrowRequest>>(getModelToken(BorrowRequest.name))
      .findById(req._id);
    expect(after!.status).toBe('FULFILLED');
  });
});
