import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { AuthService, AuthUser, RegisterBody } from './auth.service';
import { CurrentUser, Public } from './decorators';

@Controller('auth')
export class AuthController {
  constructor(private auth: AuthService) {}

  @Public()
  @Post('register')
  register(@Body() body: RegisterBody) {
    return this.auth.register(body);
  }

  @Public()
  @Post('login')
  @HttpCode(200)
  login(@Body() body: { universityId?: string; password?: string }) {
    return this.auth.login(body?.universityId, body?.password);
  }

  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return this.auth.me(user.id);
  }
}
