// Full API tests. They need MongoDB running locally (or set TEST_MONGODB_URI).
import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import {
  app, User, Question, Attempt,
  connect, disconnect, resetDb, seedQuestions, makeQuestions,
  createAdmin, login, signupStudent, auth, startTest, submitTest, getResult, saveAnswer,
} from './helpers.js';

before(connect);
after(disconnect);
beforeEach(resetDb);

// ---------------------------------------------------------------- auth
describe('auth', () => {
  it('signup creates a student and never returns the password hash', async () => {
    const res = await request(app).post('/api/auth/signup').send({ name: 'Ravi', email: 'Ravi@Test.com', password: 'Secret@123' });
    assert.equal(res.status, 201);
    assert.ok(res.body.token);
    assert.equal(res.body.user.role, 'student');
    assert.equal(res.body.user.email, 'ravi@test.com'); // lowercased
    assert.ok(!JSON.stringify(res.body).includes('passwordHash'));
  });

  it('stores a bcrypt hash, not the plain password', async () => {
    await request(app).post('/api/auth/signup').send({ name: 'Ravi', email: 'r@test.com', password: 'Secret@123' });
    const user = await User.findOne({ email: 'r@test.com' }).select('+passwordHash');
    assert.notEqual(user.passwordHash, 'Secret@123');
    assert.match(user.passwordHash, /^\$2[aby]\$\d{2}\$/);
  });

  it('ignores a role sent in the signup body (no self-made admins)', async () => {
    const res = await request(app).post('/api/auth/signup').send({ name: 'Evil', email: 'evil@test.com', password: 'Secret@123', role: 'admin' });
    assert.equal(res.status, 201);
    assert.equal(res.body.user.role, 'student');
    const admin = await request(app).get('/api/admin/questions').set(auth(res.body.token));
    assert.equal(admin.status, 403);
  });

  it('rejects duplicate email (409) and short password (400)', async () => {
    const body = { name: 'A', email: 'dup@test.com', password: 'Secret@123' };
    assert.equal((await request(app).post('/api/auth/signup').send(body)).status, 201);
    assert.equal((await request(app).post('/api/auth/signup').send(body)).status, 409);
    const short = await request(app).post('/api/auth/signup').send({ ...body, email: 'new@test.com', password: '1234567' });
    assert.equal(short.status, 400);
  });

  it('login works, and wrong password / unknown email give the same message', async () => {
    await request(app).post('/api/auth/signup').send({ name: 'A', email: 'a@test.com', password: 'Secret@123' });
    const ok = await request(app).post('/api/auth/login').send({ email: 'A@test.com', password: 'Secret@123' });
    assert.equal(ok.status, 200);
    assert.ok(ok.body.token);

    const wrong = await request(app).post('/api/auth/login').send({ email: 'a@test.com', password: 'Wrong@1234' });
    const unknown = await request(app).post('/api/auth/login').send({ email: 'nobody@test.com', password: 'Secret@123' });
    assert.equal(wrong.status, 401);
    assert.equal(unknown.status, 401);
    assert.equal(wrong.body.message, unknown.body.message);
  });

  it('/me returns the logged-in user; a deleted user is rejected', async () => {
    const { token, user } = await signupStudent();
    const me = await request(app).get('/api/auth/me').set(auth(token));
    assert.equal(me.status, 200);
    assert.equal(me.body.user.id, user.id);
    await User.deleteOne({ _id: user.id });
    assert.equal((await request(app).get('/api/auth/me').set(auth(token))).status, 401);
  });
});

// ---------------------------------------------------------------- roles
describe('role protection', () => {
  it('student cannot use admin routes (403)', async () => {
    const { token } = await signupStudent();
    assert.equal((await request(app).get('/api/admin/questions').set(auth(token))).status, 403);
    const create = await request(app).post('/api/admin/questions').set(auth(token)).send(makeQuestions(1)[0]);
    assert.equal(create.status, 403);
  });

  it('admin cannot take a test (403)', async () => {
    const adminToken = await createAdmin();
    await seedQuestions();
    assert.equal((await startTest(adminToken)).status, 403);
  });
});

// ---------------------------------------------------------------- admin CRUD
describe('admin question management', () => {
  const valid = { text: 'What is 2+2?', options: ['3', '4', '5', '6'], correctIndex: 1 };

  it('create, list, update and delete', async () => {
    const token = await createAdmin();

    const created = await request(app).post('/api/admin/questions').set(auth(token)).send(valid);
    assert.equal(created.status, 201);
    const id = created.body.question.id;

    const list = await request(app).get('/api/admin/questions').set(auth(token));
    assert.equal(list.body.questions.length, 1);
    assert.equal(list.body.questions[0].correctIndex, 1); // admin is allowed to see answers

    const updated = await request(app).put(`/api/admin/questions/${id}`).set(auth(token)).send({ ...valid, text: 'What is 1+1?', options: ['1', '2', '3', '4'] });
    assert.equal(updated.status, 200);
    assert.equal(updated.body.question.text, 'What is 1+1?');

    assert.equal((await request(app).delete(`/api/admin/questions/${id}`).set(auth(token))).status, 204);
    assert.equal((await request(app).delete(`/api/admin/questions/${id}`).set(auth(token))).status, 404);
    assert.equal((await request(app).put(`/api/admin/questions/${id}`).set(auth(token)).send(valid)).status, 404);
  });

  it('validation: 4 options, all different, non-empty, correct index 0-3, text required', async () => {
    const token = await createAdmin();
    const post = (body) => request(app).post('/api/admin/questions').set(auth(token)).send(body);

    assert.equal((await post({ ...valid, options: ['a', 'b', 'c'] })).status, 400); // 3 options
    assert.equal((await post({ ...valid, options: ['a', 'b', 'c', 'd', 'e'] })).status, 400); // 5 options
    assert.equal((await post({ ...valid, options: ['a', 'a', 'b', 'c'] })).status, 400); // duplicate
    assert.equal((await post({ ...valid, options: ['a', '', 'b', 'c'] })).status, 400); // empty option
    assert.equal((await post({ ...valid, correctIndex: 4 })).status, 400);
    assert.equal((await post({ ...valid, correctIndex: -1 })).status, 400);
    assert.equal((await post({ ...valid, correctIndex: 1.5 })).status, 400);
    assert.equal((await post({ ...valid, text: '   ' })).status, 400);
    assert.equal((await post({ options: valid.options, correctIndex: 0 })).status, 400); // no text
    assert.equal(await Question.countDocuments(), 0);
  });

  it('invalid id returns 400, not 500', async () => {
    const token = await createAdmin();
    assert.equal((await request(app).delete('/api/admin/questions/not-an-id').set(auth(token))).status, 400);
  });
});

// ---------------------------------------------------------------- starting a test
describe('starting a test', () => {
  it('needs at least 10 questions', async () => {
    await seedQuestions(9);
    const { token } = await signupStudent();
    const res = await startTest(token);
    assert.equal(res.status, 400);
  });

  it('returns 10 questions for a 10-minute window', async () => {
    await seedQuestions(12);
    const { token } = await signupStudent();
    const res = await startTest(token);
    assert.equal(res.status, 201);
    const a = res.body.attempt;
    assert.equal(a.questions.length, 10);
    assert.equal(new Set(a.questions.map((q) => q.id)).size, 10); // no repeats
    assert.equal(a.answers.length, 10);
    assert.ok(a.answers.every((x) => x === null));
    assert.equal(new Date(a.expiresAt) - new Date(a.startedAt), 10 * 60 * 1000);
    a.questions.forEach((q) => assert.equal(q.options.length, 4));
  });

  it('CORRECT ANSWERS ARE NEVER SENT while the test is running', async () => {
    await seedQuestions(12);
    const { token } = await signupStudent();
    const start = await startTest(token);
    const id = start.body.attempt.id;
    await saveAnswer(token, id, start.body.attempt.questions[0].id, 2);

    const responses = [
      start.body,
      (await startTest(token)).body, // refresh
      (await request(app).get('/api/test/active').set(auth(token))).body,
      (await request(app).get('/api/test/current').set(auth(token))).body,
      (await request(app).get('/api/test/history').set(auth(token))).body,
      (await getResult(token, id)).body, // refused before submit
    ];
    for (const body of responses) {
      const text = JSON.stringify(body).toLowerCase();
      assert.ok(!text.includes('correctindex'), 'response leaked correctIndex');
      assert.ok(!text.includes('correct'), 'response contains the word "correct"');
    }
  });

  it('REFRESH: starting again returns the same attempt, same expiresAt, same saved answers', async () => {
    await seedQuestions(12);
    const { token } = await signupStudent();
    const first = (await startTest(token)).body.attempt;
    await saveAnswer(token, first.id, first.questions[3].id, 1);

    await new Promise((r) => setTimeout(r, 1100)); // time passes
    const again = await startTest(token);
    assert.equal(again.status, 200); // resumed, not created
    assert.equal(again.body.attempt.id, first.id);
    assert.equal(again.body.attempt.expiresAt, first.expiresAt); // timer NOT reset
    assert.deepEqual(again.body.attempt.questions.map((q) => q.id), first.questions.map((q) => q.id));
    assert.equal(again.body.attempt.answers[3], 1);
    assert.equal(await Attempt.countDocuments(), 1);
  });

  it('5 parallel start requests create only ONE attempt', async () => {
    await seedQuestions(12);
    const { token } = await signupStudent();
    const results = await Promise.all(Array.from({ length: 5 }, () => startTest(token)));
    results.forEach((r) => assert.ok([200, 201].includes(r.status)));
    assert.equal(new Set(results.map((r) => r.body.attempt.id)).size, 1);
    assert.equal(await Attempt.countDocuments(), 1);
  });

  it('different students get independent attempts', async () => {
    await seedQuestions(12);
    const a = await signupStudent();
    const b = await signupStudent();
    const [ra, rb] = await Promise.all([startTest(a.token), startTest(b.token)]);
    assert.notEqual(ra.body.attempt.id, rb.body.attempt.id);
  });
});

// ---------------------------------------------------------------- answers
describe('saving answers', () => {
  let token, attempt;
  beforeEach(async () => {
    await seedQuestions(12);
    ({ token } = await signupStudent());
    attempt = (await startTest(token)).body.attempt;
  });

  it('saves and clears an answer', async () => {
    const q = attempt.questions[0].id;
    assert.equal((await saveAnswer(token, attempt.id, q, 2)).status, 200);
    assert.equal((await startTest(token)).body.attempt.answers[0], 2);
    assert.equal((await saveAnswer(token, attempt.id, q, null)).status, 200);
    assert.equal((await startTest(token)).body.attempt.answers[0], null);
  });

  it('rejects an invalid option index or a question from another test', async () => {
    const q = attempt.questions[0].id;
    assert.equal((await saveAnswer(token, attempt.id, q, 4)).status, 400);
    assert.equal((await saveAnswer(token, attempt.id, q, -1)).status, 400);
    assert.equal((await saveAnswer(token, attempt.id, q, 'a')).status, 400);
    assert.equal((await saveAnswer(token, attempt.id, '507f1f77bcf86cd799439011', 1)).status, 400);
  });

  it('another student cannot touch my attempt (404)', async () => {
    const other = await signupStudent();
    const q = attempt.questions[0].id;
    assert.equal((await saveAnswer(other.token, attempt.id, q, 1)).status, 404);
    assert.equal((await submitTest(other.token, attempt.id)).status, 404);
    assert.equal((await getResult(other.token, attempt.id)).status, 404);
  });
});

// ---------------------------------------------------------------- submit + result
describe('submit and result', () => {
  /** Starts a test and answers using the real answer key from the DB (test-only). */
  async function takeTest({ right = 10, wrong = 0 } = {}) {
    await seedQuestions(12);
    const { token } = await signupStudent();
    const attempt = (await startTest(token)).body.attempt;
    const stored = await Attempt.findById(attempt.id);
    let i = 0;
    for (const q of stored.questions) {
      if (i < right) await saveAnswer(token, attempt.id, q._id, q.correctIndex);
      else if (i < right + wrong) await saveAnswer(token, attempt.id, q._id, (q.correctIndex + 1) % 4);
      i += 1;
    }
    return { token, id: attempt.id, stored };
  }

  it('scores correctly: 6 right, 2 wrong, 2 unanswered => 6/10', async () => {
    const { token, id } = await takeTest({ right: 6, wrong: 2 });
    const submit = await submitTest(token, id);
    assert.equal(submit.status, 200);
    assert.equal(submit.body.score, 6);
    assert.equal(submit.body.total, 10);

    const result = (await getResult(token, id)).body.result;
    assert.equal(result.score, 6);
    assert.equal(result.questions.length, 10);
    const rightCount = result.questions.filter((q) => q.selectedIndex === q.correctIndex).length;
    const unanswered = result.questions.filter((q) => q.selectedIndex === null).length;
    assert.equal(rightCount, 6);
    assert.equal(unanswered, 2);
    assert.equal(result.timedOut, false);
  });

  it('perfect score and zero score', async () => {
    const perfect = await takeTest({ right: 10 });
    assert.equal((await submitTest(perfect.token, perfect.id)).body.score, 10);
    await resetDb();
    const none = await takeTest({ right: 0 });
    assert.equal((await submitTest(none.token, none.id)).body.score, 0);
  });

  it('result is refused (403) until the test is submitted, then correct answers appear', async () => {
    const { token, id } = await takeTest();
    assert.equal((await getResult(token, id)).status, 403);
    await submitTest(token, id);
    const res = await getResult(token, id);
    assert.equal(res.status, 200);
    assert.ok(res.body.result.questions.every((q) => Number.isInteger(q.correctIndex)));
  });

  it('CANNOT SUBMIT TWICE: second submit is 409 and the score does not change', async () => {
    const { token, id } = await takeTest({ right: 4 });
    const first = await submitTest(token, id);
    const before = await Attempt.findById(id);
    const second = await submitTest(token, id);
    assert.equal(first.status, 200);
    assert.equal(second.status, 409);
    const after = await Attempt.findById(id);
    assert.equal(after.score, 4);
    assert.equal(+after.submittedAt, +before.submittedAt);
  });

  it('5 PARALLEL SUBMITS: exactly one succeeds, the rest get 409', async () => {
    const { token, id } = await takeTest({ right: 7 });
    const results = await Promise.all(Array.from({ length: 5 }, () => submitTest(token, id)));
    const statuses = results.map((r) => r.status).sort();
    assert.deepEqual(statuses, [200, 409, 409, 409, 409]);
    assert.equal((await Attempt.findById(id)).score, 7);
  });

  it('answers cannot be changed after submit (409)', async () => {
    const { token, id, stored } = await takeTest({ right: 3 });
    await submitTest(token, id);
    const res = await saveAnswer(token, id, stored.questions[5]._id, 0);
    assert.equal(res.status, 409);
    assert.equal((await Attempt.findById(id)).answers[5], null);
  });

  it('after submitting, the student can start a brand new test', async () => {
    const { token, id } = await takeTest();
    await submitTest(token, id);
    const next = await startTest(token);
    assert.equal(next.status, 201);
    assert.notEqual(next.body.attempt.id, id);
  });

  it('editing or deleting questions later does not change a finished result', async () => {
    const { token, id, stored } = await takeTest({ right: 5 });
    await submitTest(token, id);
    await Question.deleteMany({});
    const result = (await getResult(token, id)).body.result;
    assert.equal(result.score, 5);
    assert.equal(result.questions.length, 10);
    assert.equal(result.questions[0].text, stored.questions[0].text);
  });
});

// ---------------------------------------------------------------- timer / expiry
describe('timer and auto-submit', () => {
  async function startAndExpire({ answered = 3 } = {}) {
    await seedQuestions(12);
    const { token } = await signupStudent();
    const attempt = (await startTest(token)).body.attempt;
    const stored = await Attempt.findById(attempt.id);
    for (let i = 0; i < answered; i += 1) {
      await saveAnswer(token, attempt.id, stored.questions[i]._id, stored.questions[i].correctIndex);
    }
    // Pretend 11 minutes have passed (simulates closing the browser and coming back late)
    const past = new Date(Date.now() - 60 * 1000);
    await Attempt.updateOne({ _id: attempt.id }, { $set: { startedAt: new Date(+past - 10 * 60 * 1000), expiresAt: past } });
    return { token, id: attempt.id };
  }

  it('saving an answer after time is up is rejected and the attempt is auto-submitted', async () => {
    const { token, id } = await startAndExpire({ answered: 3 });
    const stored = await Attempt.findById(id);
    const res = await saveAnswer(token, id, stored.questions[8]._id, 0);
    assert.equal(res.status, 409);
    const after = await Attempt.findById(id);
    assert.equal(after.status, 'submitted');
    assert.equal(after.score, 3); // only the answers saved before the deadline count
    assert.equal(after.answers[8], null);
  });

  it('coming back after expiry: old attempt is finalised and shows in history as timed out', async () => {
    const { token, id } = await startAndExpire({ answered: 4 });
    const history = await request(app).get('/api/test/history').set(auth(token));
    assert.equal(history.status, 200);
    assert.equal(history.body.attempts.length, 1);
    const item = history.body.attempts[0];
    assert.equal(item.id, id);
    assert.equal(item.score, 4);
    assert.equal(item.timedOut, true);
    assert.ok(item.timeTakenMs <= 10 * 60 * 1000); // capped at 10 minutes
  });

  it('active-attempt endpoint does not return an expired attempt', async () => {
    const { token } = await startAndExpire();
    const res = await request(app).get('/api/test/active').set(auth(token));
    assert.equal(res.status, 200);
    assert.equal(res.body.attempt, null);
  });

  it('result of an expired attempt is available (auto-submitted)', async () => {
    const { token, id } = await startAndExpire({ answered: 2 });
    const res = await getResult(token, id);
    assert.equal(res.status, 200);
    assert.equal(res.body.result.score, 2);
    assert.equal(res.body.result.timedOut, true);
  });

  it('manual submit after the deadline cannot be done twice either', async () => {
    const { token, id } = await startAndExpire();
    const first = await submitTest(token, id);
    const second = await submitTest(token, id);
    assert.equal(first.status, 200);
    assert.equal(second.status, 409);
  });
});

// ---------------------------------------------------------------- history
describe('history', () => {
  it('lists only submitted attempts, newest first, with score, date and time taken', async () => {
    await seedQuestions(12);
    const { token } = await signupStudent();

    const a1 = (await startTest(token)).body.attempt;
    await submitTest(token, a1.id);
    await new Promise((r) => setTimeout(r, 20));
    const a2 = (await startTest(token)).body.attempt;
    await submitTest(token, a2.id);
    await new Promise((r) => setTimeout(r, 20));
    await startTest(token); // third one still running: must NOT be listed

    const res = await request(app).get('/api/test/history').set(auth(token));
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.attempts.map((a) => a.id), [a2.id, a1.id]);
    for (const item of res.body.attempts) {
      assert.equal(item.total, 10);
      assert.ok(Number.isInteger(item.score));
      assert.ok(item.submittedAt);
      assert.ok(item.timeTakenMs >= 0);
    }
  });

  it("does not show another student's attempts", async () => {
    await seedQuestions(12);
    const a = await signupStudent();
    const b = await signupStudent();
    const att = (await startTest(a.token)).body.attempt;
    await submitTest(a.token, att.id);
    const res = await request(app).get('/api/test/history').set(auth(b.token));
    assert.equal(res.body.attempts.length, 0);
  });
});

// ---------------------------------------------------------------- test page reload
describe('GET /api/test/current (test page load / refresh)', () => {
  const current = (token) => request(app).get('/api/test/current').set(auth(token));

  it('never creates a test', async () => {
    await seedQuestions(12);
    const { token } = await signupStudent();
    const res = await current(token);
    assert.equal(res.status, 200);
    assert.deepEqual(res.body, { attempt: null, lastAttemptId: null });
    assert.equal(await Attempt.countDocuments(), 0);
  });

  it('returns the running attempt with its saved answers', async () => {
    await seedQuestions(12);
    const { token } = await signupStudent();
    const started = (await startTest(token)).body.attempt;
    await saveAnswer(token, started.id, started.questions[2].id, 3);
    const res = await current(token);
    assert.equal(res.body.attempt.id, started.id);
    assert.equal(res.body.attempt.expiresAt, started.expiresAt);
    assert.equal(res.body.attempt.answers[2], 3);
  });

  it('REFRESH AFTER TIME UP: returns the auto-submitted result id instead of a new test', async () => {
    await seedQuestions(12);
    const { token } = await signupStudent();
    const started = (await startTest(token)).body.attempt;
    const past = new Date(Date.now() - 1000);
    await Attempt.updateOne({ _id: started.id }, { $set: { expiresAt: past } });

    const res = await current(token);
    assert.equal(res.body.attempt, null);
    assert.equal(res.body.lastAttemptId, started.id);
    assert.equal(await Attempt.countDocuments(), 1); // no new attempt
    assert.equal((await Attempt.findById(started.id)).status, 'submitted');
    assert.equal((await getResult(token, started.id)).body.result.timedOut, true);
  });

  it('after a normal submit, points to that result', async () => {
    await seedQuestions(12);
    const { token } = await signupStudent();
    const started = (await startTest(token)).body.attempt;
    await submitTest(token, started.id);
    const res = await current(token);
    assert.equal(res.body.attempt, null);
    assert.equal(res.body.lastAttemptId, started.id);
  });
});
