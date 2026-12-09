import { render } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { vi } from 'vitest';
import { AuthProvider } from '../context/AuthContext';

export const STUDENT = { id: 'u1', name: 'Asha Patil', email: 'asha@test.com', role: 'student' };
export const ADMIN = { id: 'u2', name: 'Admin', email: 'admin@test.com', role: 'admin' };

/** Pretend this user is already logged in (what AuthProvider reads on load). */
export function loginAs(user) {
  localStorage.setItem('mcq_token', 'test-token');
  localStorage.setItem('mcq_user', JSON.stringify(user));
}

const jsonResponse = (status, body) =>
  new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const toCall = (url, init = {}) => ({
  method: init.method || 'GET',
  path: new URL(url).pathname.replace(/^\/api/, ''),
  body: init.body ? JSON.parse(init.body) : undefined,
});

/**
 * Replaces fetch with a fake backend. `handler({ method, path, body })` returns
 * [status, body], or nothing for 404. GET /auth/me answers with the logged-in
 * user unless the handler handles it.
 */
export function mockApi(handler = () => undefined) {
  const fetchMock = vi.fn(async (url, init) => {
    const call = toCall(url, init);
    const result = await handler(call);
    if (result) return jsonResponse(result[0], result[1]);
    if (call.method === 'GET' && call.path === '/auth/me') {
      return jsonResponse(200, { user: JSON.parse(localStorage.getItem('mcq_user')) });
    }
    return jsonResponse(404, { message: `No mock for ${call.method} ${call.path}` });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

/** API calls made so far, as { method, path, body }, without the background /auth/me check. */
export const apiCalls = (fetchMock) =>
  fetchMock.mock.calls.map(([url, init]) => toCall(url, init)).filter((c) => c.path !== '/auth/me');

/** Shows where the router ended up, for redirect assertions. */
export function ShowPath() {
  return <p data-testid="path">{useLocation().pathname}</p>;
}

/** Renders `routes` (Route elements) inside the real AuthProvider, starting at `path`. */
export function renderAt(path, routes) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <Routes>
          {routes}
          <Route path="*" element={<ShowPath />} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>
  );
}
