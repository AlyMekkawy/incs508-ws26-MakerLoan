import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { IS_PUBLIC } from './decorators';

/** Global guard: every route needs a valid JWT unless marked @Public() (R03 deny-by-default). */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private jwt: JwtService,
    private reflector: Reflector,
  ) {}

  async canActivate(ctx: ExecutionContext) {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    const req = ctx.switchToHttp().getRequest();
    const header: string = req.headers.authorization ?? '';
    // EventSource cannot send headers, so SSE streams may pass ?token=.
    const token = header.startsWith('Bearer ') ? header.slice(7) : req.query?.token;
    if (token) {
      try {
        req.user = await this.jwt.verifyAsync(token);
      } catch {
        if (!isPublic) throw new UnauthorizedException('Session expired, please sign in again.');
      }
    }
    if (!req.user && !isPublic) throw new UnauthorizedException('Please sign in.');
    return true;
  }
}
