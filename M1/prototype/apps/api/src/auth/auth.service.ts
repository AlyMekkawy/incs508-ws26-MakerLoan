import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { JwtService } from '@nestjs/jwt';
import { Model } from 'mongoose';
import * as bcrypt from 'bcryptjs';
import { User } from '../database/schemas';
import { IdType, Role } from '../database/enums';

export interface RegisterBody {
  universityId?: string;
  idType?: string;
  name?: string;
  email?: string;
  password?: string;
}

/** What the JWT carries and what @CurrentUser() returns. */
export interface AuthUser {
  id: string;
  universityId: string;
  role: Role;
}

const ALLOWED_ID_TYPES = Object.values(IdType) as string[];

@Injectable()
export class AuthService {
  constructor(
    @InjectModel(User.name) private users: Model<User>,
    private jwt: JwtService,
  ) {}

  async register(body: RegisterBody) {
    const { universityId, idType, name, email, password } = body ?? {};
    // R01: only ID types listed in P1 (Student ID, staff ID) may sign up.
    if (!idType || !ALLOWED_ID_TYPES.includes(idType)) {
      throw new BadRequestException(
        `idType must be one of ${ALLOWED_ID_TYPES.join(', ')} (P1). "${idType ?? ''}" is not allowed.`,
      );
    }
    const missing = Object.entries({ universityId, name, email, password })
      .filter(([, v]) => typeof v !== 'string' || !v.trim())
      .map(([k]) => k);
    if (missing.length) throw new BadRequestException(`Missing fields: ${missing.join(', ')}`);
    if (password!.length < 8)
      throw new BadRequestException('Password must be at least 8 characters.');
    const id = universityId!.trim().toUpperCase();
    if (await this.users.exists({ universityId: id })) {
      throw new ConflictException(`University ID ${id} is already registered.`);
    }
    const user = await this.users.create({
      universityId: id,
      idType,
      name: name!.trim(),
      email: email!.trim(),
      passwordHash: await bcrypt.hash(password!, 10),
      role: Role.STUDENT, // R04: everyone starts as STUDENT; IT Admin promotes staff.
    });
    return this.toPublic(user);
  }

  async login(universityId?: string, password?: string) {
    const user = await this.users
      .findOne({ universityId: universityId?.trim().toUpperCase() })
      .select('+passwordHash');
    if (!user || !password || !(await bcrypt.compare(password, user.passwordHash))) {
      throw new UnauthorizedException('Wrong university ID or password.');
    }
    const payload: AuthUser = { id: user.id, universityId: user.universityId, role: user.role };
    return { accessToken: await this.jwt.signAsync(payload), user: this.toPublic(user) };
  }

  async me(id: string) {
    const user = await this.users.findById(id);
    if (!user) throw new UnauthorizedException();
    return this.toPublic(user);
  }

  private toPublic(user: any) {
    const { id, universityId, idType, name, email, role } = user;
    return { id, universityId, idType, name, email, role };
  }
}
