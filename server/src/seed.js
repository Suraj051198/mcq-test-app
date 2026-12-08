// Usage:
//   npm run seed            -> create/refresh demo users, add questions if none exist
//   npm run seed -- --reset -> wipe the whole database first
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { env } from './config/env.js';
import { connectDB } from './config/db.js';
import { User } from './models/User.js';
import { Question } from './models/Question.js';
import './models/Attempt.js'; // registered so syncIndexes() recreates its indexes too
import { questions } from './data/questions.js';

const demoUsers = [
  { name: 'Admin', email: 'admin@test.com', password: 'Admin@123', role: 'admin' },
  { name: 'Demo Student', email: 'student@test.com', password: 'Student@123', role: 'student' },
];

await connectDB(env.mongoUri);

if (process.argv.includes('--reset')) {
  await mongoose.connection.dropDatabase();
  await mongoose.syncIndexes(); // recreate unique indexes removed by the drop
  console.log('Database wiped');
}

for (const u of demoUsers) {
  const passwordHash = await bcrypt.hash(u.password, 10);
  await User.findOneAndUpdate(
    { email: u.email },
    { name: u.name, role: u.role, passwordHash },
    { upsert: true, setDefaultsOnInsert: true }
  );
  console.log(`User ready: ${u.email} / ${u.password} (${u.role})`);
}

const existing = await Question.countDocuments();
if (existing === 0) {
  await Question.insertMany(questions);
  console.log(`Inserted ${questions.length} questions`);
} else {
  console.log(`${existing} questions already exist, skipped (use --reset to start fresh)`);
}

await mongoose.disconnect();
