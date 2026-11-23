import { BadRequestException } from '@nestjs/common';
import { AuthService } from './auth.service';

describe('AuthService.register (R01 unit)', () => {
  // The ID-type check runs before any DB access, so a stub model is enough.
  const svc = new AuthService({} as any, {} as any);
  const base = { universityId: 'X1', name: 'N', email: 'n@x', password: 'password123' };

  it.each(['PASSPORT', 'NATIONAL_ID', '', undefined])('rejects idType %p', async (idType) => {
    await expect(svc.register({ ...base, idType })).rejects.toBeInstanceOf(BadRequestException);
  });
});
