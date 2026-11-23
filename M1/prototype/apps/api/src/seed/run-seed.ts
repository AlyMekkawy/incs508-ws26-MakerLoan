import { config } from 'dotenv';
import { resolve } from 'path';
import { seed } from './seed';

config({ path: resolve(__dirname, '../../../../.env') });

const uri = process.env.MONGODB_URI;
if (!uri || uri.startsWith('<')) {
  console.log(
    'MONGODB_URI is not set: the API seeds its in-memory database on every start. Nothing to do.',
  );
  process.exit(0);
}
seed(uri)
  .then((r) => console.log(`Seeded ${r.users} users and ${r.items} items.`))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
