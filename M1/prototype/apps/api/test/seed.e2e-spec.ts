import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import * as path from 'path';
import * as fs from 'fs';
import { seed } from '../src/seed/seed';

const cacheDir = path.resolve(__dirname, '../../../node_modules/.cache/mongodb-memory-server');
if (fs.existsSync(cacheDir)) {
  process.env.MONGOMS_DOWNLOAD_DIR ??= cacheDir;
}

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

/* REVIEW (demo data): not tied to a requirement; keeps the fixtures the other tests rely on.
   No changes. Passes. */
