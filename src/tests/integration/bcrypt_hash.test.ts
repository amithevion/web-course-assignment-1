import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import bcrypt from 'bcrypt';
import User from '../../models/user_model';
import mongoose from 'mongoose';
import appPromise from '../../app';
import request from 'supertest';
import type { Express } from 'express';

// E01-REQ-40 and INV-7: the users code hashes passwords with the `bcrypt` package (lecture 02 A),
// with `genSalt(10)` (lecture 02 A).

let app: Express;

beforeAll(async () => {
  app = await appPromise;
  await Promise.all([User.init()]);
  await Promise.all([User.deleteMany()]);
});

beforeEach(async () => {
  await Promise.all([User.deleteMany()]);
});

afterAll((done) => {
  mongoose.connection.close();
  done();
});

describe('E01-REQ-40: bcrypt', () => {
  test('stores a bcrypt hash that the bcrypt package verifies, with a salt of cost 10', async () => {
    const password = 'Secret123';
    await request(app)
      .post('/auth/register')
      .send({ name: 'Dana', email: 'dana@example.com', password })
      .expect(200);
    const stored = await User.findOne({ email: 'dana@example.com' }).select('+password');
    const hash = stored!.password;
    expect(hash).toMatch(/^\$2[aby]\$10\$/);
    expect(hash).not.toContain(password);
    expect(await bcrypt.compare(password, hash)).toBe(true);
    expect(await bcrypt.compare('Secret124', hash)).toBe(false);
    expect(bcrypt.getRounds(hash)).toBe(10);
  });

  test('depends on bcrypt and not on bcryptjs', () => {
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
