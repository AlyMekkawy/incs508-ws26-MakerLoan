import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { closeApp, createApp, tokenFor } from './helpers';

describe('Role assignment (R04)', () => {
  let app: INestApplication;
  let admin: string;
  const http = () => request(app.getHttpServer());
  const findUser = async (universityId: string) =>
    (
      await http()
        .get(`/users?universityId=${universityId}`)
        .set('Authorization', `Bearer ${admin}`)
        .expect(200)
    ).body[0];
  const setRole = (id: string, role: string, token = admin) =>
    http().patch(`/users/${id}/role`).set('Authorization', `Bearer ${token}`).send({ role });

  beforeAll(async () => {
    app = await createApp();
    admin = await tokenFor(app, 'T2004');
  });
  afterAll(() => closeApp(app));

  it('R04: staff promoted to Loan Desk gains desk access on next login', async () => {
    const staff = await findUser('T2005');
    expect(staff.role).toBe('STUDENT'); // default
    const before = await tokenFor(app, 'T2005');
    await http().get('/loans').set('Authorization', `Bearer ${before}`).expect(403);

    const res = await setRole(staff.id, 'LOAN_DESK').expect(200);
    expect(res.body.role).toBe('LOAN_DESK');
    const after = await tokenFor(app, 'T2005');
    await http().get('/loans').set('Authorization', `Bearer ${after}`).expect(200);
    await setRole(staff.id, 'STUDENT').expect(200);
    await http().get('/loans').set('Authorization', `Bearer ${after}`).expect(403);
  });

  it('R04: an elevated role for a student ID is refused', async () => {
    const student = await findUser('S1001');
    const res = await setRole(student.id, 'SAFETY_OFFICER').expect(400);
    expect(res.body.message).toMatch(/student ID/);
    await setRole(student.id, 'STUDENT').expect(200);
  });

  it('R04: unknown role is refused, non-admin gets 403', async () => {
    const staff = await findUser('T2005');
    await setRole(staff.id, 'LECTURER').expect(400);
    await setRole(staff.id, 'FINANCE_OFFICER').expect(400);
    const desk = await tokenFor(app, 'T2001');
    await setRole(staff.id, 'IT_ADMIN', desk).expect(403);
    await http().get('/users').set('Authorization', `Bearer ${desk}`).expect(403);
  });
});
