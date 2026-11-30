import { Controller, Get, INestApplication } from '@nestjs/common';
import request from 'supertest';
import { CurrentUser, Public, Roles } from '../src/auth/decorators';
import { AuthUser } from '../src/auth/auth.service';
import { Role } from '../src/database/enums';
import { closeApp, createApp, tokenFor } from './helpers';

/** One probe endpoint per role, so the guard is tested independent of any feature module. */
@Controller('probe')
class ProbeController {
  @Public() @Get('public') open() {
    return 'ok';
  }
  @Get('signed-in') me(@CurrentUser() u: AuthUser) {
    return u;
  }
  @Roles(Role.LOAN_DESK) @Get('desk') desk() {
    return 'ok';
  }
  @Roles(Role.SAFETY_OFFICER) @Get('safety') safety() {
    return 'ok';
  }
  @Roles(Role.FINANCE_OFFICER) @Get('finance') finance() {
    return 'ok';
  }
  @Roles(Role.IT_ADMIN) @Get('admin') admin() {
    return 'ok';
  }
}

const LOGIN: Record<Role, string> = {
  STUDENT: 'S1001',
  LOAN_DESK: 'T2001',
  SAFETY_OFFICER: 'T2002',
  FINANCE_OFFICER: 'T2003',
  IT_ADMIN: 'T2004',
};
const ENDPOINT: Partial<Record<Role, string>> = {
  LOAN_DESK: 'desk',
  SAFETY_OFFICER: 'safety',
  FINANCE_OFFICER: 'finance',
  IT_ADMIN: 'admin',
};

describe('Guards (R03 deny-by-default, R02 CurrentUser)', () => {
  let app: INestApplication;
  const tokens = {} as Record<Role, string>;
  const get = (path: string, role?: Role) => {
    const r = request(app.getHttpServer()).get(`/probe/${path}`);
    return role ? r.set('Authorization', `Bearer ${tokens[role]}`) : r;
  };

  beforeAll(async () => {
    app = await createApp([ProbeController]);
    for (const role of Object.values(Role)) tokens[role] = await tokenFor(app, LOGIN[role]);
  });
  afterAll(() => closeApp(app));

  it('R03: @Public routes work without sign-in; others return 401', async () => {
    await get('public').expect(200);
    await get('signed-in').expect(401);
    await get('desk').expect(401);
  });

  it('R02: @CurrentUser exposes id, universityId and role', async () => {
    const res = await get('signed-in', Role.STUDENT).expect(200);
    expect(res.body).toMatchObject({ universityId: 'S1001', role: 'STUDENT' });
    expect(res.body.id).toBeDefined();
  });

  it('R03: a student gets 403 on every privileged endpoint', async () => {
    for (const path of Object.values(ENDPOINT)) {
      const res = await get(path!, Role.STUDENT).expect(403);
      expect(res.body.message).toMatch(/not permitted/);
    }
  });

  it('R03: a Loan Desk worker gets 403 on a Finance Officer endpoint', async () => {
    await get('finance', Role.LOAN_DESK).expect(403);
  });

  it.each(Object.values(Role))('R03: %s passes its own check and fails another', async (role) => {
    if (role === Role.STUDENT) {
      await get('signed-in', role).expect(200);
      await get('desk', role).expect(403);
    } else if (role === Role.IT_ADMIN) {
      // IT Admin has all permissions; its failing case is an invalid token.
      for (const path of Object.values(ENDPOINT)) await get(path!, role).expect(200);
      await request(app.getHttpServer())
        .get('/probe/admin')
        .set('Authorization', 'Bearer forged')
        .expect(401);
    } else {
      await get(ENDPOINT[role]!, role).expect(200);
      await get('admin', role).expect(403);
    }
  });
});

/* REVIEW (R02, R03): adequate. Tests the guards with probe routes; the per-endpoint check is in
   permissions.e2e-spec.ts. No changes. Passes. */
