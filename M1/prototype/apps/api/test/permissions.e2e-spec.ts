import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { closeApp, createApp, tokenFor } from './helpers';

/**
 * R03: "denies any and every attempt to use a function that is not permitted to it as per P5".
 * Every real endpoint × every caller, straight from docs/PERMISSIONS.md.
 * A denied caller must get exactly 401 (not signed in) or 403 (wrong role).
 * An allowed caller must get past both guards (anything but 401/403); dummy ids/bodies are used
 * so allowed calls end in 400/404 and do not change shared state.
 */
type Caller = 'anon' | 'STUDENT' | 'LOAN_DESK' | 'SAFETY_OFFICER' | 'FINANCE_OFFICER' | 'IT_ADMIN';
const CALLERS: Caller[] = [
  'anon',
  'STUDENT',
  'LOAN_DESK',
  'SAFETY_OFFICER',
  'FINANCE_OFFICER',
  'IT_ADMIN',
];
const LOGIN: Record<Exclude<Caller, 'anon'>, string> = {
  STUDENT: 'S1001',
  LOAN_DESK: 'T2001',
  SAFETY_OFFICER: 'T2002',
  FINANCE_OFFICER: 'T2003',
  IT_ADMIN: 'T2004',
};
const ZERO = '000000000000000000000000';
const SIGNED_IN: Caller[] = CALLERS.filter((c) => c !== 'anon');

interface Row {
  method: 'get' | 'post' | 'patch';
  path: string;
  body?: object;
  allowed: Caller[];
}

const MATRIX: Row[] = [
  // Auth
  { method: 'get', path: '/auth/me', allowed: SIGNED_IN },
  // Items (public)
  { method: 'get', path: '/items', allowed: CALLERS },
  { method: 'get', path: '/items/categories', allowed: CALLERS },
  { method: 'get', path: `/items/${ZERO}`, allowed: CALLERS },
  // Loans
  { method: 'post', path: '/loans/checkout', body: {}, allowed: ['LOAN_DESK', 'IT_ADMIN'] },
  { method: 'post', path: `/loans/${ZERO}/return`, allowed: ['LOAN_DESK', 'IT_ADMIN'] },
  { method: 'get', path: '/loans', allowed: ['LOAN_DESK', 'IT_ADMIN'] },
  // Users
  { method: 'get', path: '/users', allowed: ['IT_ADMIN'] },
  {
    method: 'patch',
    path: `/users/${ZERO}/role`,
    body: { role: 'STUDENT' },
    allowed: ['IT_ADMIN'],
  },
  // Fines
  { method: 'get', path: '/fines/mine', allowed: SIGNED_IN },
  { method: 'get', path: '/fines', allowed: ['LOAN_DESK', 'FINANCE_OFFICER', 'IT_ADMIN'] },
  { method: 'post', path: `/fines/${ZERO}/pay`, allowed: ['FINANCE_OFFICER', 'IT_ADMIN'] },
  // Notifications
  { method: 'get', path: '/notifications', allowed: SIGNED_IN },
  { method: 'get', path: '/notifications/unread-count', allowed: SIGNED_IN },
  { method: 'post', path: `/notifications/${ZERO}/read`, allowed: SIGNED_IN },
  { method: 'get', path: '/outbox', allowed: SIGNED_IN },
  // Demo clock (hours: 0 is refused with 400 after the guards, so the clock never moves)
  { method: 'get', path: '/demo/clock', allowed: CALLERS },
  { method: 'post', path: '/demo/advance-time', body: { hours: 0 }, allowed: SIGNED_IN },
  // Safety
  { method: 'post', path: '/safety-trainings', body: {}, allowed: ['SAFETY_OFFICER', 'IT_ADMIN'] },
  { method: 'get', path: '/safety-trainings', allowed: ['SAFETY_OFFICER', 'IT_ADMIN'] },
  { method: 'get', path: '/safety-trainings/lookup', allowed: ['SAFETY_OFFICER', 'IT_ADMIN'] },
  // Borrow requests
  { method: 'post', path: '/requests', body: {}, allowed: SIGNED_IN },
  { method: 'get', path: '/requests/mine', allowed: SIGNED_IN },
  { method: 'get', path: '/requests', allowed: ['LOAN_DESK', 'IT_ADMIN'] },
  { method: 'post', path: `/requests/${ZERO}/approve`, allowed: ['LOAN_DESK', 'IT_ADMIN'] },
  {
    method: 'post',
    path: `/requests/${ZERO}/deny`,
    body: { reason: 'probe' },
    allowed: ['LOAN_DESK', 'IT_ADMIN'],
  },
];

describe('R03 permission matrix (docs/PERMISSIONS.md, every endpoint × every role)', () => {
  let app: INestApplication;
  const tokens = {} as Record<Caller, string>;

  const call = (row: Row, token?: string) => {
    let r = request(app.getHttpServer())[row.method](row.path);
    if (token) r = r.set('Authorization', `Bearer ${token}`);
    return row.body ? r.send(row.body) : r;
  };

  beforeAll(async () => {
    app = await createApp();
    for (const [caller, uid] of Object.entries(LOGIN)) {
      tokens[caller as Caller] = await tokenFor(app, uid);
    }
  });
  afterAll(() => closeApp(app));

  const cases = MATRIX.flatMap((row) =>
    CALLERS.map((caller) => ({
      label: `${row.method.toUpperCase()} ${row.path}`,
      row,
      caller,
      allowed: row.allowed.includes(caller),
    })),
  );

  it.each(cases)('R03: $label as $caller (allowed: $allowed)', async ({ row, caller, allowed }) => {
    const res = await call(row, tokens[caller]);
    if (allowed) {
      expect([401, 403]).not.toContain(res.status);
    } else {
      expect(res.status).toBe(caller === 'anon' ? 401 : 403);
    }
  });

  it('R03: a tampered, foreign-signed or expired token is refused with 401', async () => {
    const protectedRow = MATRIX.find((r) => r.path === '/users')!;
    // Same signature, payload edited to claim IT_ADMIN
    const [h, , s] = tokens.STUDENT.split('.');
    const claims = Buffer.from(
      JSON.stringify({ id: ZERO, universityId: 'S1001', role: 'IT_ADMIN' }),
    ).toString('base64url');
    expect((await call(protectedRow, `${h}.${claims}.${s}`)).status).toBe(401);

    // Use the real admin's id so only the signature / expiry can make these fail.
    const me = await request(app.getHttpServer())
      .get('/auth/me')
      .set('Authorization', `Bearer ${tokens.IT_ADMIN}`)
      .expect(200);
    const jwt = app.get(JwtService);
    const payload = { id: me.body.id, universityId: 'T2004', role: 'IT_ADMIN' };
    expect((await call(protectedRow, await jwt.signAsync(payload))).status).toBe(200); // control
    const foreign = await jwt.signAsync(payload, { secret: 'some-other-secret' });
    expect((await call(protectedRow, foreign)).status).toBe(401);

    const expired = await jwt.signAsync(payload, { expiresIn: -60 });
    expect((await call(protectedRow, expired)).status).toBe(401);
  });
});

/* REVIEW (R03): NEW. Before this file, only a sample of endpoints was checked per module. This
   one checks all 26 endpoints × 6 callers from docs/PERMISSIONS.md (156 cases), plus tampered,
   foreign-signed and expired tokens. All pass: no permission gap found. */
