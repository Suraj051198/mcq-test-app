import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import AuthLayout from '../components/AuthLayout';
import { Alert, Button, Field } from '../components/ui';
import { homePath, useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import { useSlowHint } from '../lib/hooks';

export default function Signup() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const slow = useSlowHint(loading);

  const update = (e) => setForm((f) => ({ ...f, [e.target.name]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (form.password.length < 8) {
      setError('Password must be at least 8 characters');
      return;
    }
    setError('');
    setLoading(true);
    try {
      const { token, user } = await api('/auth/signup', { method: 'POST', body: form });
      login(token, user);
      navigate(homePath(user), { replace: true });
    } catch (err) {
      setError(err.message);
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Sign up as a student to take the test"
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-indigo-600 hover:text-indigo-700">
            Log in
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {error && <Alert>{error}</Alert>}
        <Field label="Full name" id="name" name="name" autoComplete="name" required value={form.name} onChange={update} />
        <Field label="Email" id="email" name="email" type="email" autoComplete="email" required value={form.email} onChange={update} />
        <Field
          label="Password"
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          hint="At least 8 characters"
          value={form.password}
          onChange={update}
        />
        <Button type="submit" loading={loading} className="w-full">
          Create account
        </Button>
        {slow && (
          <p className="text-center text-xs text-slate-500">
            Waking up the server. The first request can take up to a minute on the free plan.
          </p>
        )}
      </form>
    </AuthLayout>
  );
}
