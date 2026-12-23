import { main } from './seed_database';

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
