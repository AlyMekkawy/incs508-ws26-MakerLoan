import { Global, Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import * as path from 'path';
import * as fs from 'fs';
import { models } from './schemas';
import { seed } from '../seed/seed';

// Ensure embedded MongoDB finds the downloaded binary in workspace root node_modules
const cacheDir = path.resolve(__dirname, '../../../../node_modules/.cache/mongodb-memory-server');
if (fs.existsSync(cacheDir)) {
  process.env.MONGOMS_DOWNLOAD_DIR ??= cacheDir;
}

// Expose `id` instead of `_id`, drop `__v` in every JSON response.
mongoose.set('toJSON', {
  virtuals: true,
  versionKey: false,
  transform: (_doc, ret: any) => {
    delete ret._id;
    return ret;
  },
});

let memory: MongoMemoryServer | undefined;

export async function stopMemoryServer() {
  await memory?.stop();
  memory = undefined;
}

@Global()
@Module({
  imports: [
    MongooseModule.forRootAsync({
      useFactory: async () => {
        const uri = process.env.MONGODB_URI;
        if (uri && !uri.startsWith('<')) return { uri };
        // No Atlas URI: embedded MongoDB, seeded on startup so graders need zero setup.
        memory = await MongoMemoryServer.create();
        const memUri = memory.getUri('makerloan');
        await seed(memUri);
        return { uri: memUri };
      },
    }),
    MongooseModule.forFeature(models),
  ],
  exports: [MongooseModule],
})
export class DatabaseModule {}
