import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { seed } from '../src/seed/seed';

describe('seed', () => {
  let mem: MongoMemoryServer;
  beforeAll(async () => (mem = await MongoMemoryServer.create()));
  afterAll(() => mem.stop());

  it('is repeatable and covers every role, 5+ categories and the demo loan', async () => {
    const uri = mem.getUri('seedtest');
    await seed(uri);
    const r = await seed(uri);
    expect(r).toEqual({ users: 7, items: 15 });

    const conn = await mongoose.createConnection(uri).asPromise();
    const db = conn.db!;
    const roles = await db.collection('users').distinct('role');
    expect(roles.sort()).toEqual(
      ['FINANCE_OFFICER', 'IT_ADMIN', 'LOAN_DESK', 'SAFETY_OFFICER', 'STUDENT'].sort(),
    );
    expect((await db.collection('items').distinct('category')).length).toBeGreaterThanOrEqual(5);
    expect(await db.collection('safetytrainings').countDocuments()).toBe(1);
    expect(await db.collection('loans').countDocuments({ status: 'OVERDUE' })).toBe(1);
    await conn.close();
  });
});
