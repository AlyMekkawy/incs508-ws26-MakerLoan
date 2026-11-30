import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { ItemsService } from '../src/items/items.service';
import { ItemStatus } from '../src/database/enums';
import { closeApp, createApp, tokenFor } from './helpers';

const HIDDEN = { visitor: '', STUDENT: 'S1001', LOAN_DESK: 'T2001', FINANCE_OFFICER: 'T2003' };
const SHOWN = { SAFETY_OFFICER: 'T2002', IT_ADMIN: 'T2004' };

/** First SSE event for `itemId` as raw text, after triggering a change. */
async function streamText(
  base: string,
  itemId: string,
  token: string,
  trigger: () => Promise<unknown>,
) {
  const ctrl = new AbortController();
  const res = await fetch(`${base}/items/${itemId}/stream${token ? `?token=${token}` : ''}`, {
    signal: ctrl.signal,
  });
  const reader = res.body!.getReader();
  await new Promise((r) => setTimeout(r, 100));
  await trigger();
  let buf = '';
  while (!buf.includes('\n\n')) buf += new TextDecoder().decode((await reader.read()).value);
  ctrl.abort();
  return buf;
}

describe('GPS location is Safety Officer (+ IT Admin) only (R03)', () => {
  let app: INestApplication;
  let base: string;
  let itemId: string;
  const tokens: Record<string, string> = {};
  const get = (path: string, who: string) => {
    const r = request(app.getHttpServer()).get(path);
    return tokens[who] ? r.set('Authorization', `Bearer ${tokens[who]}`) : r;
  };

  beforeAll(async () => {
    app = await createApp();
    await app.listen(0);
    base = (await app.getUrl()).replace('[::1]', 'localhost');
    for (const [who, uid] of Object.entries({ ...HIDDEN, ...SHOWN }))
      tokens[who] = uid ? await tokenFor(app, uid) : '';
    itemId = (await get('/items?q=CNC', 'visitor')).body[0].id;
  });
  afterAll(() => closeApp(app));

  const bump = () => app.get(ItemsService).setStatus(itemId, ItemStatus.AVAILABLE);

  it.each(Object.keys(HIDDEN))('%s: no GPS in list, detail or stream', async (who) => {
    expect(JSON.stringify((await get('/items', who)).body)).not.toMatch(/gps/i);
    expect(JSON.stringify((await get(`/items/${itemId}`, who)).body)).not.toMatch(/gps/i);
    const event = await streamText(base, itemId, tokens[who], bump);
    expect(event).toMatch(/"status"/);
    expect(event).not.toMatch(/gps/i);
  });

  it.each(Object.keys(SHOWN))('%s: GPS in list, detail and stream', async (who) => {
    expect((await get('/items', who)).body[0].gpsLat).toEqual(expect.any(Number));
    expect((await get(`/items/${itemId}`, who)).body.gpsLng).toEqual(expect.any(Number));
    expect(await streamText(base, itemId, tokens[who], bump)).toMatch(/"gpsLat":\d/);
  });
});

/* REVIEW (R03, GPS rule): adequate. List, detail and SSE stream are checked for every role.
   No changes. Passes. */
