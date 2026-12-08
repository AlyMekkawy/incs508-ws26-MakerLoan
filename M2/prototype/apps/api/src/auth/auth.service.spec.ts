import { BadRequestException, ConflictException, UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { mongo } from 'mongoose';
import { AuthService } from './auth.service';
import { IdType, Role } from '../database/enums';

describe('AuthService (R01, R04 unit)', () => {
  let usersModel: any;
  let jwt: any;
  let svc: AuthService;

  beforeEach(() => {
    usersModel = {
      create: jest.fn(),
      findOne: jest.fn(),
      findById: jest.fn(),
    };
    jwt = { signAsync: jest.fn().mockResolvedValue('signed.jwt.token') };
    svc = new AuthService(usersModel, jwt);
  });

  const base = {
    universityId: 's9001',
    name: 'Nour',
    email: 'Nour@Uni.Example',
    password: 'password123',
  };

  it.each(['PASSPORT', 'NATIONAL_ID', '', undefined, 123 as any])(
    'rejects invalid idType %p (R01)',
    async (idType) => {
      await expect(svc.register({ ...base, idType })).rejects.toBeInstanceOf(BadRequestException);
    },
  );

  it('rejects missing fields, bad email, short password, and duplicate universityId', async () => {
    await expect(
      svc.register({
        idType: IdType.STUDENT_ID,
        universityId: ' ',
        name: 'A',
        email: 'a@b.c',
        password: 'password123',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    await expect(
      svc.register({ ...base, idType: IdType.STUDENT_ID, email: 'invalid-email' }),
    ).rejects.toBeInstanceOf(BadRequestException);

    await expect(
      svc.register({ ...base, idType: IdType.STUDENT_ID, password: 'short' }),
    ).rejects.toBeInstanceOf(BadRequestException);

    usersModel.create.mockRejectedValue(new mongo.MongoServerError({ code: 11000 }));
    await expect(svc.register({ ...base, idType: IdType.STAFF_ID })).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('registers normalized universityId & lowercase email with STUDENT default role and omits passwordHash', async () => {
    usersModel.create.mockImplementation(async (doc: any) => ({ id: 'u1', ...doc }));

    const res = await svc.register({ ...base, idType: IdType.STAFF_ID });
    expect(usersModel.create).toHaveBeenCalledWith(
      expect.objectContaining({
        universityId: 'S9001',
        idType: IdType.STAFF_ID,
        name: 'Nour',
        email: 'nour@uni.example',
        role: Role.STUDENT,
      }),
    );
    expect((res as any).passwordHash).toBeUndefined();
    expect(res).toEqual({
      id: 'u1',
      universityId: 'S9001',
      idType: IdType.STAFF_ID,
      name: 'Nour',
      email: 'nour@uni.example',
      role: Role.STUDENT,
    });
  });

  it('login verifies password and signs JWT; rejects non-string/wrong credentials', async () => {
    const hash = await bcrypt.hash('password123', 4);
    const select = jest.fn().mockResolvedValue({
      id: 'u1',
      universityId: 'S9001',
      idType: IdType.STUDENT_ID,
      name: 'Nour',
      email: 'nour@uni.example',
      role: Role.STUDENT,
      passwordHash: hash,
    });
    usersModel.findOne.mockReturnValue({ select });

    const out = await svc.login(' s9001 ', 'password123');
    expect(usersModel.findOne).toHaveBeenCalledWith({ universityId: 'S9001' });
    expect(jwt.signAsync).toHaveBeenCalledWith({
      id: 'u1',
      universityId: 'S9001',
      role: Role.STUDENT,
    });
    expect(out.accessToken).toBe('signed.jwt.token');
    expect((out.user as any).passwordHash).toBeUndefined();

    await expect(svc.login({ $ne: '' }, 'password123')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    await expect(svc.login('s9001', 'wrong')).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('me throws UnauthorizedException when user no longer exists', async () => {
    usersModel.findById.mockResolvedValue(null);
    await expect(svc.me('missing')).rejects.toBeInstanceOf(UnauthorizedException);
  });
});

/* REVIEW (R01, R04 unit): adequate with a mocked model; end-to-end behaviour is in auth.e2e.
   No changes. Passes. */
