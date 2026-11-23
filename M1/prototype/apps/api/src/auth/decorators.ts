import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import { Role } from '../database/enums';
import type { AuthUser } from './auth.service';

export const IS_PUBLIC = 'isPublic';
export const ROLES = 'roles';

/** Route needs no sign-in. A token, if sent, is still read so @CurrentUser() works. */
export const Public = () => SetMetadata(IS_PUBLIC, true);

/** Only these roles (plus IT_ADMIN, who passes every check) may call the route. */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES, roles);

/** The signed-in user: { id, universityId, role }. Undefined on a public route without a token. */
export const CurrentUser = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): AuthUser | undefined => ctx.switchToHttp().getRequest().user,
);
