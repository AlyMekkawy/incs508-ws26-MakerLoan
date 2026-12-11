import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { closeApp, createApp, tokenFor } from './helpers';

describe('Equipment costs (R16)', () => {
  let app: INestApplication;
  let itemId: string;
  const token: Record<string, string> = {};
  const as = (uid: string) => ({ Authorization: `Bearer ${token[uid]}` });
  const http = () => request(app.getHttpServer());
  const setCosts = (body: object, uid = 'T2003', id = itemId) =>
    http().patch(`/items/${id}/costs`).set(as(uid)).send(body);
  const costs = { purchaseCostEgp: 12000, purchaseDate: '2025-09-01', replacementCostEgp: 15000 };

  beforeAll(async () => {
    app = await createApp();
    for (const uid of ['S1001', 'T2001', 'T2003', 'T2004']) token[uid] = await tokenFor(app, uid);
    itemId = (await http().get('/items?q=CNC')).body[0].id;
  });
  afterAll(() => closeApp(app));

  it('a Finance Officer records purchase cost, purchase date and replacement cost in EGP', async () => {
    const res = await setCosts(costs).expect(200);
    expect(res.body).toMatchObject(costs);
    const read = await http().get(`/items/${itemId}`).set(as('T2003')).expect(200);
    expect(read.body).toMatchObject(costs);
  });

  it('the costs can be updated one field at a time without losing the others', async () => {
    const res = await setCosts({ replacementCostEgp: 16000 }).expect(200);
    expect(res.body).toMatchObject({ ...costs, replacementCostEgp: 16000 });
  });

  it('costs are visible to Finance and IT Admin only', async () => {
    expect((await http().get(`/items/${itemId}`).set(as('T2004')).expect(200)).body).toMatchObject({
      purchaseCostEgp: 12000,
    });
    for (const uid of ['S1001', 'T2001']) {
      const body = (await http().get(`/items/${itemId}`).set(as(uid)).expect(200)).body;
      expect(JSON.stringify(body)).not.toMatch(/purchaseCostEgp|purchaseDate|replacementCostEgp/);
    }
    const anon = (await http().get(`/items/${itemId}`).expect(200)).body;
    expect(anon.purchaseCostEgp).toBeUndefined();
    expect(JSON.stringify((await http().get('/items').expect(200)).body)).not.toMatch(/CostEgp/);
  });

  it('rejects an empty update, negative or non-numeric costs and invalid or future dates', async () => {
    const bad: object[] = [
      {},
      { purchaseCostEgp: -1 },
      { replacementCostEgp: '100' },
      { purchaseCostEgp: Number.MAX_SAFE_INTEGER + 1 },
      { purchaseDate: 'yesterday' },
      { purchaseDate: '2025-02-30' },
      { purchaseDate: '2999-01-01' },
    ];
    for (const body of bad) await setCosts(body).expect(400);
    expect((await setCosts({}).expect(400)).body.message).toMatch(/at least one/i);
    const read = await http().get(`/items/${itemId}`).set(as('T2003')).expect(200);
    expect(read.body).toMatchObject({ ...costs, replacementCostEgp: 16000 });
  });

  it('null clears a saved value and leaves the others', async () => {
    await setCosts({ purchaseCostEgp: null, purchaseDate: null }).expect(200);
    const { body } = await http().get(`/items/${itemId}`).set(as('T2003')).expect(200);
    expect(body.purchaseCostEgp ?? null).toBeNull();
    expect(body.purchaseDate ?? null).toBeNull();
    expect(body.replacementCostEgp).toBe(16000);
  });

  it('answers 404 for an unknown or malformed item id', async () => {
    await setCosts(costs, 'T2003', '000000000000000000000000').expect(404);
    await setCosts(costs, 'T2003', 'nope').expect(404);
  });

  it('R03: Student and Loan Desk cannot edit costs (403); IT Admin can; visitors get 401', async () => {
    await setCosts(costs, 'S1001').expect(403);
    await setCosts(costs, 'T2001').expect(403);
    await setCosts(costs, 'T2004').expect(200);
    await http().patch(`/items/${itemId}/costs`).send(costs).expect(401);
  });
});
