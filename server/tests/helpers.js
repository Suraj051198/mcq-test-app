import './setup.js';
import mongoose from 'mongoose';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { TEST_DB_URI } from './setup.js';
import { createApp } from '../src/app.js';
import { User } from '../src/models/User.js';
import { Question } from '../src/models/Question.js';
import { Attempt } from '../src/models/Attempt.js';

export const app = createApp();
export { User, Question, Attempt };

export async function connect() {
  await mongoose.connect(TEST_DB_URI, { serverSelectionTimeoutMS: 5000 });
  await Attempt.init(); // make sure the unique partial index exists before racing tests
  await User.init();
}

export const disconnect = () => mongoose.disconnect();

export async function resetDb() {
  await Promise.all([User.deleteMany({}), Question.deleteMany({}), Attempt.deleteMany({})]);
}

/** n valid questions; the correct option is always index (i % 4). */
export const makeQuestions = (n = 12) =>
  Array.from({ length: n }, (_, i) => ({
    text: `Question number ${i + 1}?`,
    options: [`q${i}-a`, `q${i}-b`, `q${i}-c`, `q${i}-d`],
    correctIndex: i % 4,
  }));

export const seedQuestions = (n = 12) => Question.insertMany(makeQuestions(n));

export async function createAdmin(email = 'admin@test.com', password = 'Admin@123') {
  const passwordHash = await bcrypt.hash(password, 4); // low cost = fast tests
  await User.create({ name: 'Admin', email, passwordHash, role: 'admin' });
  return login(email, password);
}

export async function login(email, password) {
  const res = await request(app).post('/api/auth/login').send({ email, password });
  return res.body.token;
}

let counter = 0;
/** Signs up a fresh student and returns { token, user, email }. */
export async function signupStudent(prefix = 'stu') {
  counter += 1;
  const email = `${prefix}${counter}-${Date.now()}@test.com`;
  const res = await request(app).post('/api/auth/signup').send({ name: 'Student', email, password: 'Student@123' });
  return { token: res.body.token, user: res.body.user, email };
}

export const auth = (token) => ({ Authorization: `Bearer ${token}` });

export const startTest = (token) => request(app).post('/api/test/start').set(auth(token));
export const submitTest = (token, id) => request(app).post(`/api/test/${id}/submit`).set(auth(token));
export const getResult = (token, id) => request(app).get(`/api/test/${id}/result`).set(auth(token));
export const saveAnswer = (token, id, questionId, selectedIndex) =>
  request(app).put(`/api/test/${id}/answer`).set(auth(token)).send({ questionId, selectedIndex });
