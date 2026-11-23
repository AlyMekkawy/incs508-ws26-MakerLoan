import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { CurrentUser, Public, Roles } from '../auth/decorators';
import { AuthUser } from '../auth/auth.service';
import { Role } from '../database/enums';
import { ItemQuery, ItemsService } from './items.service';

@Controller('items')
export class ItemsController {
  constructor(private items: ItemsService) {}

  // R06: catalogue and status are visible to everyone, even without signing in.
  @Public()
  @Get()
  list(@Query() query: ItemQuery, @CurrentUser() user?: AuthUser) {
    return this.items.list(query, user?.role);
  }

  @Public()
  @Get('categories')
  categories() {
    return this.items.categories();
  }

  @Public()
  @Get(':id')
  get(@Param('id') id: string, @CurrentUser() user?: AuthUser) {
    return this.items.get(id, user?.role);
  }

  @Roles(Role.LOAN_DESK)
  @Post()
  create(@Body() body: Record<string, unknown>) {
    return this.items.create(body);
  }

  @Roles(Role.LOAN_DESK)
  @Patch(':id')
  update(@Param('id') id: string, @Body() body: Record<string, unknown>) {
    return this.items.update(id, body);
  }
}
