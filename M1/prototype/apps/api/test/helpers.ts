import { INestApplication, Type } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import * as path from 'path';
import * as fs from 'fs';
import { AppModule } from '../src/app.module';
import { stopMemoryServer } from '../src/database/database.module';
import { DEMO_PASSWORD } from '../src/seed/seed';

const cacheDir = path.resolve(__dirname, '../../../node_modules/.cache/mongodb-memory-server');
if (fs.existsSync(cacheDir)) {
  process.env.MONGOMS_DOWNLOAD_DIR ??= cacheDir;
}

/** Boots the full API on a fresh, seeded in-memory MongoDB. */
export async function createApp(controllers: Type[] = []): Promise<INestApplication> {
  delete process.env.MONGODB_URI;
  process.env.JWT_SECRET = 'test-secret';
  const mod = await Test.createTestingModule({ imports: [AppModule], controllers }).compile();
  const app = mod.createNestApplication();
  await app.init();
  return app;
}

export async function closeApp(app: INestApplication) {
  await app.close();
  await stopMemoryServer();
}

/** Logs in a seeded demo user and returns the bearer token. */
export async function tokenFor(app: INestApplication, universityId: string): Promise<string> {
  const res = await request(app.getHttpServer())
    .post('/auth/login')
    .send({ universityId, password: DEMO_PASSWORD })
    .expect(200);
  return res.body.accessToken;
}
