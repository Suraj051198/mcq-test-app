// These tests need NO database: they check behaviour that is decided before MongoDB is touched.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { app } from './helpers.js';

describe('smoke (no database needed)', () => {
  it('health check works', async () => {
    const res = await request(app).get('/api/health');
    assert.equal(res.status, 200);
    assert.deepEqual(res.body, { ok: true });
  });

  it('unknown route returns 404 JSON', async () => {
    const res = await request(app).get('/api/nope');
    assert.equal(res.status, 404);
  });

  it('protected routes reject requests without a token (401)', async () => {
    for (const [method, path] of [
      ['get', '/api/auth/me'],
      ['get', '/api/admin/questions'],
      ['post', '/api/test/start'],
      ['get', '/api/test/history'],
      ['post', '/api/test/507f1f77bcf86cd799439011/submit'],
      ['get', '/api/test/507f1f77bcf86cd799439011/result'],
    ]) {
      const res = await request(app)[method](path);
      assert.equal(res.status, 401, `${method.toUpperCase()} ${path}`);
    }
  });

  it('rejects a tampered / wrongly signed token (401)', async () => {
    const forged = jwt.sign({ id: '507f1f77bcf86cd799439011', role: 'admin' }, 'some-other-secret');
    const res = await request(app).get('/api/admin/questions').set('Authorization', `Bearer ${forged}`);
    assert.equal(res.status, 401);
  });

  it('rejects an unsigned (alg=none) token (401)', async () => {
    const none = jwt.sign({ id: '507f1f77bcf86cd799439011', role: 'admin' }, '', { algorithm: 'none' });
    const res = await request(app).get('/api/admin/questions').set('Authorization', `Bearer ${none}`);
    assert.equal(res.status, 401);
  });

  it('invalid JSON body returns 400', async () => {
    const res = await request(app).post('/api/auth/login').set('Content-Type', 'application/json').send('{bad json');
    assert.equal(res.status, 400);
  });

  it('login/signup validate required fields before touching the DB (400)', async () => {
    const login = await request(app).post('/api/auth/login').send({});
    assert.equal(login.status, 400);
    const signup = await request(app).post('/api/auth/signup').send({ name: 'x', email: 'a@b.co', password: 'short' });
    assert.equal(signup.status, 400);
  });

  it('failed logins are rate limited (429 after 20)', async () => {
    let last;
    for (let i = 0; i < 22; i += 1) last = await request(app).post('/api/auth/login').send({});
    assert.equal(last.status, 429);
  });
});
