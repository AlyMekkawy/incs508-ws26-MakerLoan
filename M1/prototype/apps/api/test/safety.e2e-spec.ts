import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { closeApp, createApp, tokenFor } from './helpers';
import { SafetyService } from '../src/safety/safety.service';

describe('Safety trainings API and permissions (R14, P4-03)', () => {
  let app: INestApplication;
  let safetyOfficerToken: string;
  let adminToken: string;
  let studentToken: string;
  let deskToken: string;
  let financeToken: string;
  let printerItem: any;
  let drillItem: any;

  beforeAll(async () => {
    app = await createApp();
    safetyOfficerToken = await tokenFor(app, 'T2002'); // Safety Officer
    adminToken = await tokenFor(app, 'T2004'); // IT Admin
    studentToken = await tokenFor(app, 'S1001'); // Student
    deskToken = await tokenFor(app, 'T2001'); // Loan Desk
    financeToken = await tokenFor(app, 'T2003'); // Finance Officer

    const http = () => request(app.getHttpServer());
    const [printer] = (await http().get('/items?q=Prusa MK4')).body;
    const [drill] = (await http().get('/items?q=Cordless Drill')).body;
    printerItem = printer;
    drillItem = drill;
  });

  afterAll(() => closeApp(app));

  const http = () => request(app.getHttpServer());

  it('R14: Safety Officer can look up a user by universityId via /safety-trainings/lookup; non-safety roles get 403', async () => {
    const res = await http()
      .get('/safety-trainings/lookup?universityId=s1001')
      .set('Authorization', `Bearer ${safetyOfficerToken}`)
      .expect(200);
    expect(res.body).toMatchObject({
      universityId: 'S1001',
      name: 'Sara Student',
      role: 'STUDENT',
    });
    expect(res.body.passwordHash).toBeUndefined();

    await http()
      .get('/safety-trainings/lookup?universityId=S1001')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    await http()
      .get('/safety-trainings/lookup?universityId=NOPE')
      .set('Authorization', `Bearer ${safetyOfficerToken}`)
      .expect(404);
    await http()
      .get('/safety-trainings/lookup')
      .set('Authorization', `Bearer ${safetyOfficerToken}`)
      .expect(400);

    for (const tok of [studentToken, deskToken, financeToken]) {
      await http()
        .get('/safety-trainings/lookup?universityId=S1001')
        .set('Authorization', `Bearer ${tok}`)
        .expect(403);
    }
    await http().get('/safety-trainings/lookup?universityId=S1001').expect(401);
  });

  it('R14: Safety Officer can record safety training with 201 (records who recorded it and when)', async () => {
    const res = await http()
      .post('/safety-trainings')
      .set('Authorization', `Bearer ${safetyOfficerToken}`)
      .send({ universityId: 'S1001', itemId: printerItem.id });

    expect(res.status).toBe(201);
    expect(res.body.universityId).toBe('S1001');
    expect(res.body.itemId).toBe(printerItem.id);
    expect(res.body.itemName).toBe('3D Printer Prusa MK4');
    expect(res.body.recordedByName).toBe('Samir Safety');
    expect(res.body.recordedByUniversityId).toBe('T2002');
    expect(res.body.recordedAt).toBeDefined();

    const safetyService = app.get(SafetyService);
    const hasTraining = await safetyService.hasTraining(res.body.userId, printerItem.id);
    expect(hasTraining).toBe(true);

    const hasDrillTraining = await safetyService.hasTraining(res.body.userId, drillItem.id);
    expect(hasDrillTraining).toBe(false);
  });

  it('R14: duplicate training for same user and item returns 409 Conflict', async () => {
    const res = await http()
      .post('/safety-trainings')
      .set('Authorization', `Bearer ${safetyOfficerToken}`)
      .send({ universityId: 'S1001', itemId: printerItem.id });

    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/already recorded/i);
  });

  it('R14: IT Admin can also record safety training', async () => {
    const res = await http()
      .post('/safety-trainings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ universityId: 'S1002', itemId: printerItem.id });

    expect(res.status).toBe(201);
    expect(res.body.universityId).toBe('S1002');
  });

  it('R14: Student, Loan Desk and Finance Officer get 403 on POST /safety-trainings', async () => {
    for (const [, token] of [
      ['Student', studentToken],
      ['Loan Desk', deskToken],
      ['Finance', financeToken],
    ]) {
      const res = await http()
        .post('/safety-trainings')
        .set('Authorization', `Bearer ${token}`)
        .send({ universityId: 'S1001', itemId: drillItem.id });
      expect(res.status).toBe(403);
    }
  });

  it('R14: unauthenticated call gets 401', async () => {
    const res = await http()
      .post('/safety-trainings')
      .send({ universityId: 'S1001', itemId: drillItem.id });
    expect(res.status).toBe(401);
  });

  it('R14: unknown universityId or itemId returns 404', async () => {
    const badUser = await http()
      .post('/safety-trainings')
      .set('Authorization', `Bearer ${safetyOfficerToken}`)
      .send({ universityId: 'NONEXISTENT', itemId: drillItem.id });
    expect(badUser.status).toBe(404);

    const badItem = await http()
      .post('/safety-trainings')
      .set('Authorization', `Bearer ${safetyOfficerToken}`)
      .send({ universityId: 'S1001', itemId: '507f1f77bcf86cd799439011' });
    expect(badItem.status).toBe(404);
  });

  it('R14: a lowercase or padded university ID is recorded against the right user; malformed input -> 400', async () => {
    const [jigsaw] = (await http().get('/items?q=Jigsaw')).body;
    const res = await http()
      .post('/safety-trainings')
      .set('Authorization', `Bearer ${safetyOfficerToken}`)
      .send({ universityId: '  s1002 ', itemId: jigsaw.id })
      .expect(201);
    expect(res.body).toMatchObject({ universityId: 'S1002', itemName: 'Jigsaw' });

    for (const body of [
      { universityId: 'S1001', itemId: 'not-an-id' },
      { universityId: 'S1001' },
      { itemId: jigsaw.id },
    ]) {
      await http()
        .post('/safety-trainings')
        .set('Authorization', `Bearer ${safetyOfficerToken}`)
        .send(body)
        .expect(400);
    }
  });

  it('R14: GET /safety-trainings lists records and can filter by universityId and itemId', async () => {
    const all = await http()
      .get('/safety-trainings')
      .set('Authorization', `Bearer ${safetyOfficerToken}`);
    expect(all.status).toBe(200);
    expect(Array.isArray(all.body)).toBe(true);
    expect(all.body.length).toBeGreaterThanOrEqual(1);

    const s1001Only = await http()
      .get('/safety-trainings?universityId=S1001')
      .set('Authorization', `Bearer ${safetyOfficerToken}`);
    expect(s1001Only.status).toBe(200);
    expect(s1001Only.body.every((r: any) => r.universityId === 'S1001')).toBe(true);

    const printerOnly = await http()
      .get(`/safety-trainings?itemId=${printerItem.id}`)
      .set('Authorization', `Bearer ${safetyOfficerToken}`);
    expect(printerOnly.status).toBe(200);
    expect(printerOnly.body.every((r: any) => r.itemId === printerItem.id)).toBe(true);
  });

  it('R14: non-Safety Officer roles cannot GET /safety-trainings (403)', async () => {
    const res = await http()
      .get('/safety-trainings')
      .set('Authorization', `Bearer ${studentToken}`);
    expect(res.status).toBe(403);
  });
});

/* REVIEW (R14): strong. Added: a lowercase/padded university ID is recorded against the right
   user, and a malformed or missing itemId/universityId gives 400. Changed: 1 test added. Passes. */
