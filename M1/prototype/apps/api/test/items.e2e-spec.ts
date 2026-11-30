import { INestApplication } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import request from 'supertest';
import { closeApp, createApp, tokenFor } from './helpers';
import { Item } from '../src/database/schemas';

describe('Items API (R06)', () => {
  let app: INestApplication;
  const http = () => request(app.getHttpServer());
  const auth = async (id: string) => `Bearer ${await tokenFor(app, id)}`;
  beforeAll(async () => (app = await createApp()));
  afterAll(() => closeApp(app));

  it('R06: a visitor who is not signed in sees status on list and detail', async () => {
    const list = await http().get('/items').expect(200);
    expect(list.body).toHaveLength(15);
    for (const it of list.body) {
      expect(['AVAILABLE', 'BORROWED', 'RESERVED']).toContain(it.status);
      expect(it).not.toHaveProperty('takeHome');
    }
    const id = list.body[0].id;
    const items = app.get<Model<Item>>(getModelToken(Item.name));
    await items.collection.updateOne({ _id: new Types.ObjectId(id) }, { $set: { takeHome: true } });
    const detail = await http().get(`/items/${id}`).expect(200);
    expect(detail.body).not.toHaveProperty('takeHome');
    expect(detail.body).toMatchObject({
      status: expect.any(String),
      updatedAt: expect.any(String),
    });
  });

  it('R06: every role sees a P2 status on every item, and list and detail agree', async () => {
    const P2 = ['AVAILABLE', 'BORROWED', 'RESERVED'];
    const anon = (await http().get('/items').expect(200)).body;
    for (const id of ['S1001', 'T2001', 'T2002', 'T2003', 'T2004']) {
      const authz = await auth(id);
      const res = await http().get('/items').set('Authorization', authz).expect(200);
      expect(res.body).toHaveLength(15);
      for (const item of res.body) {
        expect(P2).toContain(item.status);
        expect(item.status).toBe(anon.find((a: any) => a.id === item.id).status);
        const detail = await http().get(`/items/${item.id}`).set('Authorization', authz);
        expect(detail.body.status).toBe(item.status);
      }
    }
    // the seeded overdue loan keeps the multimeter BORROWED
    expect(anon.find((i: any) => i.name === 'Digital Multimeter').status).toBe('BORROWED');
  });

  it('filters by name search, category and status, and rejects malformed query params', async () => {
    const q = await http().get('/items?q=laser').expect(200);
    expect(q.body.map((i: any) => i.name)).toEqual(['Laser Cutter 60W', 'Laser Distance Meter']);
    const cat = await http().get('/items?category=Media').expect(200);
    expect(cat.body).toHaveLength(2);
    const borrowed = await http().get('/items?status=BORROWED').expect(200);
    expect(borrowed.body.map((i: any) => i.name)).toEqual(['Digital Multimeter']);
    await http().get('/items?status=LOST').expect(400);
    await http().get('/items?q=a&q=b').expect(400);
    await http().get('/items/not-an-id').expect(404);
  });

  it('GPS is hidden from visitors, Student, Loan Desk and Finance; shown to Safety Officer and IT Admin', async () => {
    const anon = await http().get('/items').expect(200);
    expect(anon.body[0].gpsLat).toBeUndefined();
    for (const id of ['S1001', 'T2001', 'T2003']) {
      const res = await http()
        .get('/items')
        .set('Authorization', await auth(id));
      expect(JSON.stringify(res.body)).not.toMatch(/gps/);
    }
    for (const id of ['T2002', 'T2004']) {
      const res = await http()
        .get('/items')
        .set('Authorization', await auth(id));
      expect(res.body[0].gpsLat).toEqual(expect.any(Number));
    }
  });

  it('extra item create/edit endpoints are not exposed (not in SRS)', async () => {
    const desk = await auth('T2001');
    const list = await http().get('/items').expect(200);
    await http()
      .post('/items')
      .set('Authorization', desk)
      .send({ name: 'Heat Gun', category: 'Hand Tools', maxBorrowDays: 3 })
      .expect(404);
    await http()
      .patch(`/items/${list.body[0].id}`)
      .set('Authorization', desk)
      .send({ name: 'Renamed' })
      .expect(404);
  });
});

/* REVIEW (R06): 'every role sees status' was lenient (only body[0].status defined). It now
   requires a P2 status on all 15 items for every role, matching the visitor view and the detail
   endpoint. Changed: 1 test strengthened. Passes. */
