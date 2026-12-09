// Test environment. Imported FIRST by every test file, before any app code,
// because src/config/env.js reads process.env when it is first loaded.
//
// Tests use their OWN database so they can never touch your real data.
// Override with TEST_MONGODB_URI (the database name must contain "test").
const uri = process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/mcq_jest_test';
const dbName = new URL(uri).pathname.replace('/', '');
if (!/test/i.test(dbName)) {
  throw new Error(`Refusing to run: database name "${dbName}" must contain "test" (tests delete data).`);
}

process.env.MONGODB_URI = uri;
process.env.JWT_SECRET = 'test-secret-not-for-production';
process.env.CLIENT_URL = 'http://localhost:5173';

export const TEST_DB_URI = uri;
