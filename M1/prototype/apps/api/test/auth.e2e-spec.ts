import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { closeApp, createApp } from './helpers';

describe('Auth (R01)', () => {
  let app: INestApplication;
  const http = () => request(app.getHttpServer());
  beforeAll(async () => (app = await createApp()));
  afterAll(() => closeApp(app));

  const signup = (over: object) =>
    http()
      .post('/auth/register')
      .send({
        universityId: 'N100',
        idType: 'STUDENT_ID',
        name: 'New',
        email: 'n@uni.example',
        password: 'password123',
        ...over,
      });

  it('R01: rejects an ID type outside P1 (PASSPORT) with 400', async () => {
    const res = await signup({ universityId: 'P1', idType: 'PASSPORT' }).expect(400);
    expect(res.body.message).toMatch(/STUDENT_ID, STAFF_ID/);
  });

  it('R01: accepts a student ID, can log in, /auth/me returns role STUDENT', async () => {
    const reg = await signup({ universityId: 'N200' }).expect(201);
    expect(reg.body.role).toBe('STUDENT');
    expect(reg.body.passwordHash).toBeUndefined();
    const login = await http()
      .post('/auth/login')
      .send({ universityId: 'N200', password: 'password123' })
      .expect(200);
    const me = await http()
      .get('/auth/me')
      .set('Authorization', `Bearer ${login.body.accessToken}`)
      .expect(200);
    expect(me.body).toMatchObject({ universityId: 'N200', role: 'STUDENT' });
  });

  it('R01: accepts a staff ID and it also starts as STUDENT', async () => {
    const reg = await signup({ universityId: 'N300', idType: 'STAFF_ID' }).expect(201);
    expect(reg.body).toMatchObject({ idType: 'STAFF_ID', role: 'STUDENT' });
  });

  it('rejects a duplicate university ID with 409', async () => {
    await signup({ universityId: 'S1001' }).expect(409);
  });

  it('registers a university ID only once when two submissions overlap', async () => {
    const results = await Promise.all([
      signup({ universityId: 'N500' }),
      signup({ universityId: ' n500 ' }),
    ]);
    expect(results.map((result) => result.status).sort()).toEqual([201, 409]);
  });

  it('rejects invalid email and short password with 400', async () => {
    await signup({ universityId: 'N400', email: 'not-an-email' }).expect(400);
    await signup({ universityId: 'N401', password: 'short' }).expect(400);
  });

  it('rejects a wrong password, non-string NoSQL payloads, and a missing token', async () => {
    await http().post('/auth/login').send({ universityId: 'S1001', password: 'nope' }).expect(401);
    await http()
      .post('/auth/login')
      .send({ universityId: { $ne: '' }, password: { $ne: '' } })
      .expect(401);
    await signup({ universityId: { $ne: '' } }).expect(400);
    await http().get('/auth/me').expect(401);
  });

  it('university IDs ignore letter case and surrounding spaces (login and admin search)', async () => {
    const login = await http()
      .post('/auth/login')
      .send({ universityId: ' t2004 ', password: 'password123' })
      .expect(200);
    const found = await http()
      .get('/users?universityId=t2005')
      .set('Authorization', `Bearer ${login.body.accessToken}`)
      .expect(200);
    expect(found.body.map((u: any) => u.universityId)).toEqual(['T2005']);
  });
});
