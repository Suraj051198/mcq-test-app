import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route } from 'react-router';
import { describe, expect, it } from 'vitest';
import { GuestOnly, RequireAuth } from '../components/Routing';
import Login from '../pages/Login';
import Signup from '../pages/Signup';
import { ADMIN, STUDENT, ShowPath, apiCalls, loginAs, mockApi, renderAt } from './utils';

function renderAuthPage(path, page, handler) {
  const fetchMock = mockApi(handler);
  renderAt(
    path,
    <>
      <Route path={path} element={page} />
      <Route path="/dashboard" element={<ShowPath />} />
      <Route path="/admin" element={<ShowPath />} />
    </>
  );
  return { fetchMock, user: userEvent.setup() };
}

describe('Login page', () => {
  it("shows the server's error for wrong credentials and stores no token", async () => {
    const { user } = renderAuthPage('/login', <Login />, ({ path }) =>
      path === '/auth/login' ? [401, { message: 'Invalid email or password' }] : undefined
    );
    await user.type(screen.getByLabelText('Email'), 'asha@test.com');
    await user.type(screen.getByLabelText('Password'), 'wrongpass1');
    await user.click(screen.getByRole('button', { name: 'Log in' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password');
    expect(localStorage.getItem('mcq_token')).toBeNull();
  });

  it('demo account buttons fill in the form', async () => {
    const { user } = renderAuthPage('/login', <Login />);
    await user.click(screen.getByRole('button', { name: /Student/ }));
    expect(screen.getByLabelText('Email')).toHaveValue('student@test.com');
    expect(screen.getByLabelText('Password')).toHaveValue('Student@123');
  });

  it('logs in, stores the token and sends an admin to /admin', async () => {
    const { user, fetchMock } = renderAuthPage('/login', <Login />, ({ path }) =>
      path === '/auth/login' ? [200, { token: 'jwt-admin', user: ADMIN }] : undefined
    );
    await user.click(screen.getByRole('button', { name: /Admin/ }));
    await user.click(screen.getByRole('button', { name: 'Log in' }));

    expect(await screen.findByTestId('path')).toHaveTextContent('/admin');
    expect(localStorage.getItem('mcq_token')).toBe('jwt-admin');
    expect(apiCalls(fetchMock)[0]).toEqual({
      method: 'POST',
      path: '/auth/login',
      body: { email: 'admin@test.com', password: 'Admin@123' },
    });
  });

  it('sends a student to /dashboard', async () => {
    const { user } = renderAuthPage('/login', <Login />, ({ path }) =>
      path === '/auth/login' ? [200, { token: 'jwt-student', user: STUDENT }] : undefined
    );
    await user.click(screen.getByRole('button', { name: /Student/ }));
    await user.click(screen.getByRole('button', { name: 'Log in' }));
    expect(await screen.findByTestId('path')).toHaveTextContent('/dashboard');
  });
});

describe('Signup page', () => {
  it('checks the password length before calling the API', async () => {
    const { user, fetchMock } = renderAuthPage('/signup', <Signup />);
    await user.type(screen.getByLabelText('Full name'), 'Asha');
    await user.type(screen.getByLabelText('Email'), 'asha@test.com');
    await user.type(screen.getByLabelText('Password'), 'short');
    await user.click(screen.getByRole('button', { name: 'Create account' }));
    expect(screen.getByRole('alert')).toHaveTextContent('at least 8 characters');
    expect(apiCalls(fetchMock)).toHaveLength(0);
  });

  it('creates the account and opens the dashboard', async () => {
    const { user } = renderAuthPage('/signup', <Signup />, ({ path }) =>
      path === '/auth/signup' ? [201, { token: 'jwt-new', user: STUDENT }] : undefined
    );
    await user.type(screen.getByLabelText('Full name'), 'Asha Patil');
    await user.type(screen.getByLabelText('Email'), 'asha@test.com');
    await user.type(screen.getByLabelText('Password'), 'Secret@123');
    await user.click(screen.getByRole('button', { name: 'Create account' }));
    expect(await screen.findByTestId('path')).toHaveTextContent('/dashboard');
  });
});

describe('route guards', () => {
  const protectedRoutes = (
    <>
      <Route path="/dashboard" element={<RequireAuth role="student"><p>Student area</p></RequireAuth>} />
      <Route path="/admin" element={<RequireAuth role="admin"><p>Admin area</p></RequireAuth>} />
      <Route path="/login" element={<GuestOnly><ShowPath /></GuestOnly>} />
    </>
  );

  it('logged out: a protected page redirects to /login', async () => {
    mockApi();
    renderAt('/dashboard', protectedRoutes);
    expect(await screen.findByTestId('path')).toHaveTextContent('/login');
    expect(screen.queryByText('Student area')).not.toBeInTheDocument();
  });

  it('a student opening the admin page is sent to the dashboard', async () => {
    loginAs(STUDENT);
    mockApi();
    renderAt('/admin', protectedRoutes);
    expect(await screen.findByText('Student area')).toBeInTheDocument();
    expect(screen.queryByText('Admin area')).not.toBeInTheDocument();
  });

  it('an admin can open the admin page', async () => {
    loginAs(ADMIN);
    mockApi();
    renderAt('/admin', protectedRoutes);
    expect(await screen.findByText('Admin area')).toBeInTheDocument();
  });

  it('an expired session (401 from /auth/me) logs the user out', async () => {
    loginAs(STUDENT);
    mockApi(({ path }) => (path === '/auth/me' ? [401, { message: 'Session expired' }] : undefined));
    renderAt('/dashboard', protectedRoutes);
    expect(await screen.findByTestId('path')).toHaveTextContent('/login');
    expect(localStorage.getItem('mcq_token')).toBeNull();
  });
});
