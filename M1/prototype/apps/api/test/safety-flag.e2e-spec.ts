import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { closeApp, createApp, tokenFor } from './helpers';

/** Items that need a safety briefing, per the seed catalogue. */
const SAFETY_ITEMS = [
  'Laser Cutter 60W',
  '3D Printer Prusa MK4',
  'CNC Router',
  'Soldering Station',
  'Cordless Drill',
  'Jigsaw',
];

describe('Safety-briefing flag on item details (R07)', () => {
  let app: INestApplication;
  const http = () => request(app.getHttpServer());
  beforeAll(async () => (app = await createApp()));
  afterAll(() => closeApp(app));

  it('R07: item detail says whether a safety briefing is required', async () => {
    const [laser] = (await http().get('/items?q=Laser Cutter')).body;
    const [arduino] = (await http().get('/items?q=Arduino')).body;
    expect((await http().get(`/items/${laser.id}`)).body.requiresSafetyBriefing).toBe(true);
    expect((await http().get(`/items/${arduino.id}`)).body.requiresSafetyBriefing).toBe(false);
  });

  it('R07: every item detail page carries a true/false flag matching the catalogue, for visitors and signed-in users', async () => {
    const student = `Bearer ${await tokenFor(app, 'S1001')}`;
    const list = (await http().get('/items').expect(200)).body;
    expect(list).toHaveLength(15);
    for (const item of list) {
      const expected = SAFETY_ITEMS.includes(item.name);
      for (const authz of [undefined, student]) {
        const r = http().get(`/items/${item.id}`);
        const detail = (await (authz ? r.set('Authorization', authz) : r).expect(200)).body;
        expect(typeof detail.requiresSafetyBriefing).toBe('boolean');
        expect({ name: item.name, flag: detail.requiresSafetyBriefing }).toEqual({
          name: item.name,
          flag: expected,
        });
      }
    }
  });
});

/* REVIEW (R07): was only 2 items checked; now every item, as visitor and student, must expose a
   boolean flag matching the catalogue. Changed: added full-catalogue case. Passes. */
