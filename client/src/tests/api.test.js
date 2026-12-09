import { describe, expect, it, vi } from 'vitest';
import { ApiError, api, setUnauthorizedHandler, tokenStore } from '../lib/api';

const respondWith = (status, body) =>
  vi.fn(async () => new Response(body === undefined ? null : JSON.stringify(body), { status }));

describe('api() fetch wrapper', () => {
  it('sends the JWT and a JSON body, and returns the parsed response', async () => {
    tokenStore.set('abc123');
    const fetchMock = respondWith(200, { ok: true });
    vi.stubGlobal('fetch', fetchMock);

    await expect(api('/test/start', { method: 'POST', body: { a: 1 } })).resolves.toEqual({ ok: true });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/api\/test\/start$/);
    expect(init.method).toBe('POST');
    expect(init.headers.Authorization).toBe('Bearer abc123');
    expect(init.headers['Content-Type']).toBe('application/json');
    expect(init.body).toBe('{"a":1}');
  });

  it('sends no Authorization header when logged out', async () => {
    const fetchMock = respondWith(200, {});
    vi.stubGlobal('fetch', fetchMock);
    await api('/auth/login', { method: 'POST', body: {} });
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBeUndefined();
  });

  it('returns null for 204 No Content', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 204 })));
    await expect(api('/admin/questions/1', { method: 'DELETE' })).resolves.toBeNull();
  });

  it("throws ApiError with the server's status and message", async () => {
    vi.stubGlobal('fetch', respondWith(409, { message: 'Test already submitted' }));
    const err = await api('/test/1/submit', { method: 'POST' }).catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err.status).toBe(409);
    expect(err.message).toBe('Test already submitted');
  });

  it('uses a generic message when the error body is not JSON', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('Bad gateway', { status: 502 })));
    const err = await api('/test/history').catch((e) => e);
    expect(err.status).toBe(502);
    expect(err.message).toBe('Request failed (502)');
  });

  it('turns a network failure into status 0 with a friendly message', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch'); }));
    const err = await api('/test/history').catch((e) => e);
    expect(err.status).toBe(0);
    expect(err.message).toMatch(/Cannot reach the server/);
  });

  it('logs out on 401 when a token was sent (expired session)', async () => {
    tokenStore.set('expired');
    const onUnauthorized = vi.fn();
    setUnauthorizedHandler(onUnauthorized);
    vi.stubGlobal('fetch', respondWith(401, { message: 'Session expired' }));
    await api('/test/history').catch(() => {});
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it('does not log out on 401 without a token (wrong password on login)', async () => {
    const onUnauthorized = vi.fn();
    setUnauthorizedHandler(onUnauthorized);
    vi.stubGlobal('fetch', respondWith(401, { message: 'Invalid email or password' }));
    await api('/auth/login', { method: 'POST', body: {} }).catch(() => {});
    expect(onUnauthorized).not.toHaveBeenCalled();
  });
});
