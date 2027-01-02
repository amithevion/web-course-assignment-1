import dotenv from 'dotenv';

dotenv.config({ path: '.env.test', quiet: true });

// No test sends traces to Langfuse. Blank and not deleted, so that the keys of a developer stay
// out, of the shell and of the .env that the app loads.
for (const name of ['LANGFUSE_PUBLIC_KEY', 'LANGFUSE_SECRET_KEY', 'LANGFUSE_BASE_URL']) {
  process.env[name] = '';
}

// The app hashes with genSalt(10), slow on purpose. The tests salt with cost 4, the lowest
// bcrypt takes. bcrypt_hash.test.ts unmocks this and checks the real cost.
jest.mock('bcrypt', () => {
  const bcrypt = jest.requireActual<typeof import('bcrypt')>('bcrypt');
  return { ...bcrypt, genSalt: () => bcrypt.genSalt(4) };
});
