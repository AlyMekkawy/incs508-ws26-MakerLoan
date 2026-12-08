import 'reflect-metadata';
import { config } from 'dotenv';
import { resolve } from 'path';
config({ path: resolve(__dirname, '../../../.env') });
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  // Any origin by default: auth is a bearer token, not cookies, and the web port may shift if 3000 is busy.
  app.enableCors({ origin: process.env.WEB_ORIGIN || true });
  const port = Number(process.env.API_PORT ?? 4000);
  await app.listen(port);
  console.log(`API on http://localhost:${port}`);
}
bootstrap();
