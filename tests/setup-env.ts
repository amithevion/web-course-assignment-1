// Test-only environment. Runs before each test file; values are not secrets.
process.env.NODE_ENV = 'test';
process.env.MONGODB_URI ??= 'mongodb://127.0.0.1:27017/movie-reviews-test';
process.env.JWT_SECRET = 'test-secret-test-secret-test-secret-0123456789';
process.env.JWT_EXPIRES_IN = '1d';
process.env.BCRYPT_ROUNDS = '4';
