import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { closeApp, createApp } from './helpers';

describe('Safety-briefing flag on item details (R07)', () => {
  let app: INestApplication;
  beforeAll(async () => (app = await createApp()));
  afterAll(() => closeApp(app));

  it('R07: item detail says whether a safety briefing is required', async () => {
    const http = () => request(app.getHttpServer());
    const [laser] = (await http().get('/items?q=Laser Cutter')).body;
    const [arduino] = (await http().get('/items?q=Arduino')).body;
    expect((await http().get(`/items/${laser.id}`)).body.requiresSafetyBriefing).toBe(true);
    expect((await http().get(`/items/${arduino.id}`)).body.requiresSafetyBriefing).toBe(false);
  });
});
