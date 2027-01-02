import { main } from './reanalyze_reviews';

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
