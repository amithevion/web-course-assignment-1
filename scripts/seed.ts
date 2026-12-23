// The seed command (Half B): `npm run seed`. The work is in seed_database.ts, which the tests import.
import { main } from './seed_database';

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
