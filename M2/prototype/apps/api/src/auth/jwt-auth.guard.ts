import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { SSE_METADATA } from '@nestjs/common/constants';
import { JwtService } from '@nestjs/jwt';
import { IS_PUBLIC } from './decorators';
import { AuthService, AuthUser } from './auth.service';

/** Global guard: every route needs a valid JWT unless marked @Public() (R03 deny-by-default). */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private jwt: JwtService,
    private reflector: Reflector,
    private auth: AuthService,
  ) {}

  async canActivate(ctx: ExecutionContext) {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    const req = ctx.switchToHttp().getRequest();
    const header: string = req.headers.authorization ?? '';
    // EventSource cannot send headers, so SSE streams may pass ?token=.
    const stream = isPublic && this.reflector.get<boolean>(SSE_METADATA, ctx.getHandler());
    const token = header.startsWith('Bearer ') ? header.slice(7) : stream && req.query?.token;
    if (token) {
      let identity: (AuthUser & { exp: number }) | undefined;
      try {
        identity = await this.jwt.verifyAsync<AuthUser & { exp: number }>(token);
      } catch {
        if (!isPublic) throw new UnauthorizedException('Session expired, please sign in again.');
      }
      if (identity) {
        const { id, universityId, role } = await this.auth.me(identity.id);
        req.user = { id, universityId, role };
        req.authExpiresAt = identity.exp * 1000;
      }
    }
    if (!req.user && !isPublic) throw new UnauthorizedException('Please sign in.');
    return true;
  }
}
