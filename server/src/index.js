import { env } from './config/env.js';
import { connectDB } from './config/db.js';
import { createApp } from './app.js';

try {
  await connectDB(env.mongoUri);
} catch (err) {
  console.error('MongoDB connection failed:', err.message);
  process.exit(1);
}

createApp().listen(env.port, () => {
  console.log(`API listening on http://localhost:${env.port}`);
});
