import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { closeApp, createApp, tokenFor } from './helpers';

describe('Items API (R06)', () => {
  let app: INestApplication;
  const http = () => request(app.getHttpServer());
  const auth = async (id: string) => `Bearer ${await tokenFor(app, id)}`;
  beforeAll(async () => (app = await createApp()));
  afterAll(() => closeApp(app));

  it('R06: a visitor who is not signed in sees status on list and detail', async () => {
    const list = await http().get('/items').expect(200);
    expect(list.body).toHaveLength(15);
    for (const it of list.body) expect(['AVAILABLE', 'BORROWED', 'RESERVED']).toContain(it.status);
    const detail = await http().get(`/items/${list.body[0].id}`).expect(200);
    expect(detail.body).toMatchObject({
      status: expect.any(String),
      updatedAt: expect.any(String),
    });
  });

  it('R06: every role sees status', async () => {
    for (const id of ['S1001', 'T2001', 'T2002', 'T2003', 'T2004']) {
      const res = await http()
        .get('/items')
        .set('Authorization', await auth(id))
        .expect(200);
      expect(res.body[0].status).toBeDefined();
    }
  });

  it('filters by name search, category and status', async () => {
    const q = await http().get('/items?q=laser').expect(200);
    expect(q.body.map((i: any) => i.name)).toEqual(['Laser Cutter 60W', 'Laser Distance Meter']);
    const cat = await http().get('/items?category=Media').expect(200);
    expect(cat.body).toHaveLength(2);
    const borrowed = await http().get('/items?status=BORROWED').expect(200);
    expect(borrowed.body.map((i: any) => i.name)).toEqual(['Digital Multimeter']);
    await http().get('/items?status=LOST').expect(400);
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

  it('Loan Desk can create and edit items; Student gets 403', async () => {
    const desk = await auth('T2001');
    const created = await http()
      .post('/items')
      .set('Authorization', desk)
      .send({ name: 'Heat Gun', category: 'Hand Tools', maxBorrowDays: 3, status: 'BORROWED' })
      .expect(201);
    expect(created.body.status).toBe('AVAILABLE'); // status is not editable directly
    await http()
      .patch(`/items/${created.body.id}`)
      .set('Authorization', desk)
      .send({ takeHome: true })
      .expect(200)
      .expect((r) => expect(r.body.takeHome).toBe(true));
    await http().post('/items').set('Authorization', desk).send({ name: 'x' }).expect(400);
    await http()
      .post('/items')
      .set('Authorization', await auth('S1001'))
      .send({ name: 'y', category: 'z', maxBorrowDays: 1 })
      .expect(403);
  });
});
