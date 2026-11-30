import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { closeApp, createApp, tokenFor } from './helpers';

const PASSWORD = 'password123';
const DAY = 86_400_000;
const day = (n: number) => new Date(Date.now() + n * DAY).toISOString().slice(0, 10);

/**
 * One borrower's whole journey through the HTTP API only (no direct DB writes), in the order
 * real people would do it. Each step builds on the previous one.
 */
describe('Story: sign-up → safety training → request → approval → pickup → reminder → overdue → fine → payment', () => {
  let app: INestApplication;
  const http = () => request(app.getHttpServer());
  const bearer = (t: string) => ({ Authorization: `Bearer ${t}` });
  const t: Record<string, string> = {};
  let jigsaw: any;
  let requestId: string;
  let loan: any;

  const signup = (universityId: string, idType: string) =>
    http()
      .post('/auth/register')
      .send({
        universityId,
        idType,
        name: `User ${universityId}`,
        email: `${universityId.toLowerCase()}@uni.example`,
        password: PASSWORD,
      });
  const login = async (universityId: string) =>
    (await http().post('/auth/login').send({ universityId, password: PASSWORD }).expect(200)).body
      .accessToken as string;
  const notes = async (token: string) =>
    (await http().get('/notifications').set(bearer(token)).expect(200)).body as any[];
  const advance = (hours: number) =>
    http().post('/demo/advance-time').set(bearer(t.student)).send({ hours }).expect(200);

  beforeAll(async () => {
    app = await createApp();
    t.admin = await tokenFor(app, 'T2004');
    t.safety = await tokenFor(app, 'T2002');
    t.finance = await tokenFor(app, 'T2003');
    jigsaw = (await http().get('/items?q=Jigsaw')).body[0];
  });
  afterAll(() => closeApp(app));

  it('1. R01/R04: a new staff member signs up and starts as a Student without desk access', async () => {
    const reg = await signup('T8001', 'STAFF_ID').expect(201);
    expect(reg.body).toMatchObject({ universityId: 'T8001', idType: 'STAFF_ID', role: 'STUDENT' });
    t.desk = await login('t8001');
    await http().get('/loans').set(bearer(t.desk)).expect(403);
  });

  it('2. R04: the IT Admin finds them and makes them a Loan-Desk Worker', async () => {
    const [user] = (await http().get('/users?universityId=t8001').set(bearer(t.admin)).expect(200))
      .body;
    await http()
      .patch(`/users/${user.id}/role`)
      .set(bearer(t.admin))
      .send({ role: 'LOAN_DESK' })
      .expect(200);
    await http().get('/loans').set(bearer(t.desk)).expect(200);
  });

  it('3. R01: a new student signs up with a Student ID (a passport is refused)', async () => {
    await signup('P8001', 'PASSPORT').expect(400);
    const reg = await signup('S8001', 'STUDENT_ID').expect(201);
    expect(reg.body.role).toBe('STUDENT');
    t.student = await login('S8001');
  });

  it('4. R07/R15: the student sees the Jigsaw needs a briefing, and the request is refused', async () => {
    const detail = (await http().get(`/items/${jigsaw.id}`).expect(200)).body;
    expect(detail).toMatchObject({ status: 'AVAILABLE', requiresSafetyBriefing: true });
    const res = await http()
      .post('/requests')
      .set(bearer(t.student))
      .send({ itemId: jigsaw.id, startDate: day(0), endDate: day(3) });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('SAFETY_TRAINING_REQUIRED');
  });

  it('5. R14: the Safety Officer looks the student up and records the training', async () => {
    const who = await http()
      .get('/safety-trainings/lookup?universityId=s8001')
      .set(bearer(t.safety))
      .expect(200);
    expect(who.body.universityId).toBe('S8001');
    const rec = await http()
      .post('/safety-trainings')
      .set(bearer(t.safety))
      .send({ universityId: 'S8001', itemId: jigsaw.id })
      .expect(201);
    expect(rec.body).toMatchObject({ universityId: 'S8001', itemName: 'Jigsaw' });
  });

  it('6. R02/R08: the student requests the Jigsaw for its maximum 3 days; it is pending under their ID', async () => {
    const res = await http()
      .post('/requests')
      .set(bearer(t.student))
      .send({ itemId: jigsaw.id, startDate: day(0), endDate: day(3) })
      .expect(201);
    expect(res.body).toMatchObject({ status: 'PENDING', universityId: 'S8001' });
    requestId = res.body.id;
    const queue = (await http().get('/requests?status=PENDING').set(bearer(t.desk)).expect(200))
      .body;
    expect(queue.find((r: any) => r.id === requestId).universityId).toBe('S8001');
  });

  it('7. R10/R06: the new desk worker approves; the student is told and everyone sees RESERVED', async () => {
    await http().post(`/requests/${requestId}/approve`).set(bearer(t.desk)).expect(201);
    const approved = (await notes(t.student)).filter((n) => n.type === 'REQUEST_APPROVED');
    expect(approved).toHaveLength(1);
    expect(approved[0].message).toMatch(/Jigsaw was approved/);
    expect((await http().get(`/items/${jigsaw.id}`)).body.status).toBe('RESERVED'); // visitor
    const other = await tokenFor(app, 'S1001');
    const status = (await http().get(`/items/${jigsaw.id}`).set(bearer(other))).body.status;
    expect(status).toBe('RESERVED');
  });

  it('8. R05: the desk checks it out against the student ID; it is BORROWED and due at the approved end', async () => {
    const out = await http()
      .post('/loans/checkout')
      .set(bearer(t.desk))
      .send({ borrowerUniversityId: 's8001', itemId: jigsaw.id })
      .expect(201);
    loan = out.body;
    expect(loan).toMatchObject({ borrowerUniversityId: 'S8001', status: 'ACTIVE' });
    expect(loan.requestId).toBe(requestId);
    expect(Date.parse(loan.dueAt)).toBe(Date.parse(day(3)));
    expect((await http().get(`/items/${jigsaw.id}`)).body.status).toBe('BORROWED');
  });

  it('9. R11: 12 hours before the deadline the student gets one return reminder (bell and email)', async () => {
    const now = Date.parse((await http().get('/demo/clock')).body.now);
    const hoursLeft = (Date.parse(loan.dueAt) - now) / 3_600_000;
    await advance(hoursLeft - 11.5);
    const reminders = (await notes(t.student)).filter((n) => n.type === 'RETURN_REMINDER');
    expect(reminders).toHaveLength(1);
    expect(reminders[0].message).toMatch(/Jigsaw.*12 hours/);
    const mail = (await http().get('/outbox').set(bearer(t.student))).body;
    expect(mail.map((m: any) => m.subject)).toContain('MakerLoan: return reminder');
  });

  it('10. R12/R13: past the deadline the loan is OVERDUE, a 100 EGP fine is due and the student is blocked', async () => {
    const res = await advance(12); // 30 minutes late
    expect(res.body.markedOverdue).toBeGreaterThanOrEqual(1);
    const overdue = await http()
      .get('/loans?status=OVERDUE&borrowerUniversityId=S8001')
      .set(bearer(t.desk))
      .expect(200);
    expect(overdue.body.map((l: any) => l.id)).toEqual([loan.id]);
    expect((await notes(t.student)).some((n) => n.type === 'OVERDUE')).toBe(true);

    const [fine] = (await http().get('/fines/mine').set(bearer(t.student)).expect(200)).body;
    expect(fine).toMatchObject({ amountEgp: 100, lateDays: 1, paid: false, itemName: 'Jigsaw' });

    const [glue] = (await http().get('/items?q=Hot Glue Gun')).body;
    const now = (await http().get('/demo/clock')).body.now as string;
    const blocked = await http()
      .post('/requests')
      .set(bearer(t.student))
      .send({ itemId: glue.id, startDate: now.slice(0, 10), endDate: day(10) });
    expect(blocked.status).toBe(403);
    expect(blocked.body.code).toBe('FINE_BLOCKED');
  });

  it('11. R05/R13: the desk records the late return; the item is AVAILABLE and the fine is fixed', async () => {
    await http().post(`/loans/${loan.id}/return`).set(bearer(t.desk)).expect(200);
    expect((await http().get(`/items/${jigsaw.id}`)).body.status).toBe('AVAILABLE');
    await advance(48);
    const [fine] = (await http().get('/fines/mine').set(bearer(t.student))).body;
    expect(fine).toMatchObject({ amountEgp: 100, paid: false, loanStatus: 'RETURNED' });
  });

  it('12–13. R12: Finance records the payment and the student can request again', async () => {
    const [fine] = (
      await http()
        .get('/fines?borrowerUniversityId=S8001&status=unpaid')
        .set(bearer(t.finance))
        .expect(200)
    ).body;
    await http().post(`/fines/${fine.id}/pay`).set(bearer(t.finance)).expect(200);

    const [glue] = (await http().get('/items?q=Hot Glue Gun')).body;
    const now = (await http().get('/demo/clock')).body.now as string;
    const end = new Date(Date.parse(now) + 2 * DAY).toISOString().slice(0, 10);
    const res = await http()
      .post('/requests')
      .set(bearer(t.student))
      .send({ itemId: glue.id, startDate: now.slice(0, 10), endDate: end })
      .expect(201);
    expect(res.body).toMatchObject({ status: 'PENDING', universityId: 'S8001' });
  });
});

/* REVIEW (R01–R15 story): NEW. No user journey crossed modules before; this one walks a new
   staff member and a new student through every requirement via HTTP only, with the demo clock
   for R11–R13. Passes. */
