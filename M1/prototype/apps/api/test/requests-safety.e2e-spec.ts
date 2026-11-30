import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { closeApp, createApp, tokenFor } from './helpers';

const day = (offset: number) =>
  new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

describe('R15 end-to-end check: safety-item request rejection and acceptance', () => {
  let app: INestApplication;
  let studentToken: string;
  let safetyOfficerToken: string;
  let safetyItem: any;
  let nonSafetyItem: any;

  beforeAll(async () => {
    app = await createApp();
    // S1001 is seeded with training on 'Laser Cutter 60W', but NOT on 'Cordless Drill' or 'CNC Router'
    studentToken = await tokenFor(app, 'S1001');
    safetyOfficerToken = await tokenFor(app, 'T2002');

    const http = () => request(app.getHttpServer());
    const [drill] = (await http().get('/items?q=Cordless Drill')).body;
    const [glueGun] = (await http().get('/items?q=Hot Glue Gun')).body;
    safetyItem = drill;
    nonSafetyItem = glueGun;
  });

  afterAll(() => closeApp(app));

  const http = () => request(app.getHttpServer());

  it('R15: untrained student requests a safety item -> rejected with 403 and the safety message', async () => {
    expect(safetyItem.requiresSafetyBriefing).toBe(true);

    const res = await http()
      .post('/requests')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ itemId: safetyItem.id, startDate: day(0), endDate: day(1) });

    expect(res.status).toBe(403);
    expect(res.body.code).toBe('SAFETY_TRAINING_REQUIRED');
    expect(res.body.message).toMatch(/safety briefing required/i);
    expect(res.body.message).toContain(safetyItem.name);
  });

  it('R15: after Safety Officer records training -> the same request is accepted (201)', async () => {
    // 1. Safety Officer records training
    const recordRes = await http()
      .post('/safety-trainings')
      .set('Authorization', `Bearer ${safetyOfficerToken}`)
      .send({ universityId: 'S1001', itemId: safetyItem.id });

    expect(recordRes.status).toBe(201);
    expect(recordRes.body.itemName).toBe(safetyItem.name);

    // 2. Student requests the same item again -> now accepted!
    const reqRes = await http()
      .post('/requests')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ itemId: safetyItem.id, startDate: day(0), endDate: day(1) });

    expect(reqRes.status).toBe(201);
    expect(reqRes.body.status).toBe('PENDING');
    expect(reqRes.body.itemId).toBe(safetyItem.id);
    expect(reqRes.body.universityId).toBe('S1001');
  });

  it('R15: training on one safety item does not permit requesting another untrained safety item', async () => {
    // S1001 is now trained on Laser Cutter and Cordless Drill, but NOT on 'CNC Router'
    const [cnc] = (await http().get('/items?q=CNC Router')).body;
    expect(cnc.requiresSafetyBriefing).toBe(true);

    const res = await http()
      .post('/requests')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ itemId: cnc.id, startDate: day(0), endDate: day(1) });

    expect(res.status).toBe(403);
    expect(res.body.code).toBe('SAFETY_TRAINING_REQUIRED');
    expect(res.body.message).toMatch(/safety briefing required/i);
    expect(res.body.message).toContain(cnc.name);
  });

  it('R15: training recorded for another user does not count for this user', async () => {
    const [jigsaw] = (await http().get('/items?q=Jigsaw')).body;
    await http()
      .post('/safety-trainings')
      .set('Authorization', `Bearer ${safetyOfficerToken}`)
      .send({ universityId: 'T2005', itemId: jigsaw.id })
      .expect(201);

    const res = await http()
      .post('/requests')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ itemId: jigsaw.id, startDate: day(0), endDate: day(1) });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('SAFETY_TRAINING_REQUIRED');

    const trained = await http()
      .post('/requests')
      .set('Authorization', `Bearer ${await tokenFor(app, 'T2005')}`)
      .send({ itemId: jigsaw.id, startDate: day(0), endDate: day(1) });
    expect(trained.status).toBe(201);
  });

  it.each(['T2001', 'T2002', 'T2004'])(
    'R15: no role bypass — untrained %s requesting a safety item is rejected',
    async (uid) => {
      const [soldering] = (await http().get('/items?q=Soldering Station')).body;
      const res = await http()
        .post('/requests')
        .set('Authorization', `Bearer ${await tokenFor(app, uid)}`)
        .send({ itemId: soldering.id, startDate: day(0), endDate: day(1) });
      expect(res.status).toBe(403);
      expect(res.body.code).toBe('SAFETY_TRAINING_REQUIRED');
    },
  );

  it('non-safety items do not require safety training and are accepted directly', async () => {
    expect(nonSafetyItem.requiresSafetyBriefing).toBe(false);

    const res = await http()
      .post('/requests')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ itemId: nonSafetyItem.id, startDate: day(0), endDate: day(1) });

    expect(res.status).toBe(201);
    expect(res.body.status).toBe('PENDING');
  });
});

/* REVIEW (R15): good. Added: training recorded for another user does not count, and untrained
   Loan Desk, Safety Officer and IT Admin are still refused (no role bypass). Changed: 4 tests added.
   All pass. */
