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
    const res = await setRole(student.id, 'LOAN_DESK').expect(400);
    expect(res.body.message).toMatch(/student ID/);
    await setRole(student.id, 'STUDENT').expect(200);
  });

  it('R04: Safety Officer is no longer an assignable role', async () => {
    const staff = await findUser('T2005');
    const res = await setRole(staff.id, 'SAFETY_OFFICER').expect(400);
    expect(res.body.message).not.toMatch(/SAFETY_OFFICER,/);
  });

  it('R04: staff can be made IT Admin; the existing token gains the access at once', async () => {
    const staff = await findUser('T2005');
    const token = await tokenFor(app, 'T2005');
    await http().get('/users').set('Authorization', `Bearer ${token}`).expect(403);

    expect((await setRole(staff.id, 'IT_ADMIN').expect(200)).body.role).toBe('IT_ADMIN');
    await http().get('/users').set('Authorization', `Bearer ${token}`).expect(200);
    await setRole(staff.id, 'STUDENT').expect(200);
  });

  it('R04: staff can be made Finance Officer (P5) and gain finance access; students cannot', async () => {
    const staff = await findUser('T2005');
    const token = await tokenFor(app, 'T2005');
    const report = () => http().get('/fines/payments').set('Authorization', `Bearer ${token}`);
    await report().expect(403);

    const res = await setRole(staff.id, 'FINANCE_OFFICER').expect(200);
    expect(res.body.role).toBe('FINANCE_OFFICER');
    await report().expect(200);
    await setRole(staff.id, 'STUDENT').expect(200);
    await report().expect(403);

    const student = await findUser('S1001');
    await setRole(student.id, 'FINANCE_OFFICER').expect(400);
  });

  it('R04: a staff ID that signs up starts as STUDENT and can then be promoted', async () => {
    await http()
      .post('/auth/register')
      .send({
        universityId: 'T9001',
        idType: 'STAFF_ID',
        name: 'New Staff',
        email: 't9001@uni.example',
        password: 'password123',
      })
      .expect(201);
    const user = await findUser('T9001');
    expect(user.role).toBe('STUDENT');
    await setRole(user.id, 'LOAN_DESK').expect(200);
    expect((await findUser('T9001')).role).toBe('LOAN_DESK');
  });

  it('R04: unknown or malformed user id -> 404; not signed in -> 401', async () => {
    await setRole('000000000000000000000000', 'LOAN_DESK').expect(404);
    await setRole('not-an-id', 'LOAN_DESK').expect(404);
    await http()
      .patch('/users/000000000000000000000000/role')
      .send({ role: 'STUDENT' })
      .expect(401);
    await http().get('/users').expect(401);
  });

  it('R04: unknown role is refused, non-admin gets 403', async () => {
    const staff = await findUser('T2005');
    await setRole(staff.id, 'LECTURER').expect(400);
    const desk = await tokenFor(app, 'T2001');
    await setRole(staff.id, 'IT_ADMIN', desk).expect(403);
    await http().get('/users').set('Authorization', `Bearer ${desk}`).expect(403);
  });
});

/* REVIEW (R04): good start but covered only LOAN_DESK. Added: IT_ADMIN
   assignment taking effect on the existing token, a freshly signed-up staff ID being promoted,
   unknown/malformed id 404 and anonymous 401. Changed: 3 tests added. All pass. */
