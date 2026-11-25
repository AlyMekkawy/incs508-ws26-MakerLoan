import {
  BadRequestException,
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Patch,
  Query,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model } from 'mongoose';
import { Roles } from '../auth/decorators';
import { IdType, Role } from '../database/enums';
import { User } from '../database/schemas';

const pick = ({ id, universityId, idType, name, email, role }: any) => ({
  id,
  universityId,
  idType,
  name,
  email,
  role,
});

/** R04: IT Admin assigns roles from P5. Elevated roles only for staff IDs. */
@Roles(Role.IT_ADMIN)
@Controller('users')
export class UsersController {
  constructor(@InjectModel(User.name) private users: Model<User>) {}

  @Get()
  async find(@Query('universityId') universityId?: string) {
    const filter = universityId ? { universityId: universityId.trim().toUpperCase() } : {};
    return (await this.users.find(filter).sort({ universityId: 1 })).map(pick);
  }

  @Patch(':id/role')
  async setRole(@Param('id') id: string, @Body() body: { role?: string }) {
    const role = body?.role as Role;
    if (!Object.values(Role).includes(role)) {
      throw new BadRequestException(`role must be one of ${Object.values(Role).join(', ')} (P5).`);
    }
    const user = isValidObjectId(id) ? await this.users.findById(id) : null;
    if (!user) throw new NotFoundException(`User ${id} not found.`);
    if (user.idType === IdType.STUDENT_ID && role !== Role.STUDENT) {
      throw new BadRequestException(
        `${user.universityId} is a student ID; only staff IDs can get an elevated role.`,
      );
    }
    user.role = role;
    await user.save();
    return pick(user);
  }
}
