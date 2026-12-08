import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import AuthLayout from '../components/AuthLayout';
import { Alert, Button, Field } from '../components/ui';
import { homePath, useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import { useSlowHint } from '../lib/hooks';

const DEMO_ACCOUNTS = [
  { label: 'Student', email: 'student@test.com', password: 'Student@123' },
  { label: 'Admin', email: 'admin@test.com', password: 'Admin@123' },
];

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const slow = useSlowHint(loading);

  const update = (e) => setForm((f) => ({ ...f, [e.target.name]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const { token, user } = await api('/auth/login', { method: 'POST', body: form });
      login(token, user);
      navigate(location.state?.from?.pathname ?? homePath(user), { replace: true });
    } catch (err) {
      setError(err.message);
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Log in to take your test"
      footer={
        <>
          New here?{' '}
          <Link to="/signup" className="font-semibold text-indigo-600 hover:text-indigo-700">
            Create an account
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {error && <Alert>{error}</Alert>}
        <Field label="Email" id="email" name="email" type="email" autoComplete="email" required value={form.email} onChange={update} />
        <Field
          label="Password"
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          value={form.password}
          onChange={update}
        />
        <Button type="submit" loading={loading} className="w-full">
          Log in
        </Button>
        {slow && (
          <p className="text-center text-xs text-slate-500">
            Waking up the server. The first request can take up to a minute on the free plan.
          </p>
        )}
      </form>

      <div className="mt-6 border-t border-slate-200 pt-5">
        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Demo accounts</p>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {DEMO_ACCOUNTS.map((acc) => (
            <button
              key={acc.label}
              type="button"
              onClick={() => setForm({ email: acc.email, password: acc.password })}
              className="rounded-lg border border-slate-200 px-3 py-2 text-left text-xs transition hover:border-indigo-300 hover:bg-indigo-50"
            >
              <span className="block font-semibold text-slate-800">{acc.label}</span>
              <span className="block truncate text-slate-500">{acc.email}</span>
            </button>
          ))}
        </div>
      </div>
    </AuthLayout>
  );
}
