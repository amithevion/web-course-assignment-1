import dotenv from 'dotenv';

dotenv.config({ path: '.env.test', quiet: true });

// The app hashes with genSalt(10), slow on purpose. The tests salt with cost 4, the lowest
// bcrypt takes. bcrypt_hash.test.ts unmocks this and checks the real cost.
jest.mock('bcrypt', () => {
  const bcrypt = jest.requireActual<typeof import('bcrypt')>('bcrypt');
  return { ...bcrypt, genSalt: () => bcrypt.genSalt(4) };
});
