import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Role } from '../database/enums';
import { ROLES } from './decorators';

/** Global guard after JwtAuthGuard: enforces @Roles(...). IT Admin passes every check (P5). */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(ctx: ExecutionContext) {
    const roles = this.reflector.getAllAndOverride<Role[]>(ROLES, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    if (!roles?.length) return true;
    const role: Role | undefined = ctx.switchToHttp().getRequest().user?.role;
    if (role === Role.IT_ADMIN || (role && roles.includes(role))) return true;
    throw new ForbiddenException(
      `Your role (${role ?? 'not signed in'}) is not permitted to do this. Allowed: ${roles.join(', ')}.`,
    );
  }
}
