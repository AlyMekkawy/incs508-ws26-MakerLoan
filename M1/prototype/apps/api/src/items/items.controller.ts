import { Controller, Get, MessageEvent, Param, Query, Req, Sse } from '@nestjs/common';
import { concatMap, filter, Observable } from 'rxjs';
import { CurrentUser, Public } from '../auth/decorators';
import { AuthService, AuthUser } from '../auth/auth.service';
import { ItemQuery, ItemsService } from './items.service';

@Controller('items')
export class ItemsController {
  constructor(
    private items: ItemsService,
    private auth: AuthService,
  ) {}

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

  /** R09: pushes the item's new state the moment it changes (check-out, return, approval). */
  @Public()
  @Sse(':id/stream')
  async stream(
    @Param('id') id: string,
    @Req() request: { authExpiresAt?: number },
    @CurrentUser() user?: AuthUser,
  ): Promise<Observable<MessageEvent>> {
    await this.items.findDoc(id); // 404 before opening the stream
    return this.items.changes.pipe(
      filter((doc) => doc.id === id),
      concatMap(async (doc) => {
        const account =
          user && Date.now() < (request.authExpiresAt ?? 0)
            ? await this.auth.me(user.id)
            : undefined;
        return { data: this.items.view(doc, account?.role) } as MessageEvent;
      }),
    );
  }

  @Public()
  @Get(':id')
  get(@Param('id') id: string, @CurrentUser() user?: AuthUser) {
    return this.items.get(id, user?.role);
  }
}
