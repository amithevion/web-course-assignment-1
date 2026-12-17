import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import bcrypt from 'bcrypt';
import { UserModel } from '../../models/user_model';
import { api, setupTestDb } from '../helpers';

// E01-REQ-40 and INV-7: the users code hashes passwords with the `bcrypt` package (lecture 02 A),
// at the cost from config.

setupTestDb();

describe('E01-REQ-40: bcrypt', () => {
  it('stores a bcrypt hash that the bcrypt package verifies, at the configured cost', async () => {
    const password = 'Secret123';
    await api()
      .post('/api/v1/auth/register')
      .send({ name: 'Dana', email: 'dana@example.com', password })
      .expect(201);
    const stored = await UserModel.findOne({ email: 'dana@example.com' }).select('+passwordHash');
    const hash = stored!.passwordHash;
    expect(hash).toMatch(/^\$2[aby]\$04\$/); // BCRYPT_ROUNDS is 4 in .testenv
    expect(hash).not.toContain(password);
    expect(await bcrypt.compare(password, hash)).toBe(true);
    expect(await bcrypt.compare('Secret124', hash)).toBe(false);
    expect(bcrypt.getRounds(hash)).toBe(4);
  });

  it('depends on bcrypt and not on bcryptjs', () => {
    const pkg = JSON.parse(readFileSync(join(process.cwd(), 'package.json'), 'utf8')) as {
      dependencies: Record<string, string>;
      devDependencies: Record<string, string>;
    };
    expect(pkg.dependencies.bcrypt).toBeDefined();
    expect(pkg.dependencies.bcryptjs).toBeUndefined();
    expect(pkg.devDependencies.bcryptjs).toBeUndefined();
    const files = readdirSync(join(process.cwd(), 'src'), { recursive: true, encoding: 'utf8' });
    const importsIt = /(?:from|require\()\s*'bcryptjs'/;
    const offenders = files
      .filter((file) => file.endsWith('.ts'))
      .filter((file) => importsIt.test(readFileSync(join(process.cwd(), 'src', file), 'utf8')));
    expect(offenders).toEqual([]);
  });
});
