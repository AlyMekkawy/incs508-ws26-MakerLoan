import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { closeApp, createApp, tokenFor } from './helpers';

/** Opens the SSE stream and resolves with the first event's JSON payload. */
async function firstEvent(url: string, signal: AbortSignal): Promise<any> {
  const res = await fetch(url, { signal });
  const reader = res.body!.getReader();
  let buf = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) throw new Error('stream closed');
    buf += new TextDecoder().decode(value);
    const m = buf.match(/data: (.*)\n/);
    if (m) return JSON.parse(m[1]);
  }
}

describe('Live item status (R09)', () => {
  let app: INestApplication;
  let base: string;
  beforeAll(async () => {
    app = await createApp();
    await app.listen(0);
    base = await app.getUrl();
    base = base.replace('[::1]', 'localhost');
  });
  afterAll(() => closeApp(app));

  it('R09: a check-out reaches the item stream and detail endpoint in under 5 seconds', async () => {
    const http = request(app.getHttpServer());
    const desk = `Bearer ${await tokenFor(app, 'T2001')}`;
    const item = (await http.get('/items?q=Tripod')).body[0];
    expect(item.status).toBe('AVAILABLE');

    const ctrl = new AbortController();
    const event = firstEvent(`${base}/items/${item.id}/stream`, ctrl.signal);
    await new Promise((r) => setTimeout(r, 200)); // let the stream subscribe

    const started = Date.now();
    await http
      .post('/loans/checkout')
      .set('Authorization', desk)
      .send({ borrowerUniversityId: 'S1001', itemId: item.id })
      .expect(201);
    const pushed = await event;
    const elapsed = Date.now() - started;
    ctrl.abort();

    expect(pushed.status).toBe('BORROWED');
    expect(elapsed).toBeLessThan(5000);
    expect((await http.get(`/items/${item.id}`)).body.status).toBe('BORROWED');
  });

  it('R09: a return reaches the item stream and detail endpoint in under 5 seconds', async () => {
    const http = request(app.getHttpServer());
    const desk = `Bearer ${await tokenFor(app, 'T2001')}`;
    const item = (await http.get('/items?q=Caliper')).body[0];
    const out = await http
      .post('/loans/checkout')
      .set('Authorization', desk)
      .send({ borrowerUniversityId: 'S1001', itemId: item.id })
      .expect(201);

    const ctrl = new AbortController();
    const event = firstEvent(`${base}/items/${item.id}/stream`, ctrl.signal);
    await new Promise((r) => setTimeout(r, 200)); // let the stream subscribe

    const started = Date.now();
    await http.post(`/loans/${out.body.id}/return`).set('Authorization', desk).expect(200);
    const pushed = await event;
    const elapsed = Date.now() - started;
    ctrl.abort();

    expect(pushed.status).toBe('AVAILABLE');
    expect(pushed.gpsLat).toBeUndefined(); // anonymous stream: no GPS
    expect(elapsed).toBeLessThan(5000);
    const detail = await http.get(`/items/${item.id}`);
    expect(detail.body.status).toBe('AVAILABLE');
    expect(Date.parse(detail.body.updatedAt)).toBeGreaterThanOrEqual(started - 1000);
  });
});

/* REVIEW (R09): covered only the return push. Added the check-out push (AVAILABLE -> BORROWED
   within 5 s on the stream and the detail endpoint). Changed: 1 test added. Both pass. */
