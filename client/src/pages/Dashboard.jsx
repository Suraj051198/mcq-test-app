import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Button, Card, ErrorState, PageLoader } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import { formatClock, formatDateTime, percent } from '../lib/format';
import { useCountdown } from '../lib/hooks';
import { useStartTest } from '../lib/useStartTest';

const RULES = [
  '10 multiple-choice questions, 10 minutes in total.',
  'Each correct answer is 1 mark. No negative marking.',
  'Your answers are saved as you select them.',
  'The timer keeps running if you refresh or close the page.',
  'The test is submitted automatically when time runs out.',
];

export default function Dashboard() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const { start, starting, error: startError } = useStartTest();

  const load = useCallback(() => {
    setError('');
    Promise.all([api('/test/active'), api('/test/history')])
      .then(([active, history]) => {
        setData({
          active: active.attempt,
          clockOffset: active.attempt ? new Date(active.attempt.serverTime) - Date.now() : 0,
          history: history.attempts,
        });
      })
      .catch((err) => setError(err.message));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const remaining = useCountdown(data?.active?.expiresAt, data?.clockOffset);

  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!data) return <PageLoader />;

  const { active, history } = data;
  const canResume = active && remaining > 0;
  const best = history.length ? Math.max(...history.map((h) => percent(h.score, h.total))) : null;
  const firstName = user.name.split(' ')[0];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Hi, {firstName}</h1>
        <p className="mt-1 text-sm text-slate-600">
          {canResume ? 'You have a test in progress.' : 'Ready when you are.'}
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="relative overflow-hidden rounded-2xl bg-indigo-600 p-6 text-white shadow-sm sm:p-8 lg:col-span-2">
          <div className="pointer-events-none absolute -right-16 -top-16 size-56 rounded-full bg-white/10" />
          <div className="pointer-events-none absolute -bottom-20 right-24 size-40 rounded-full bg-white/5" />
          <p className="text-sm font-medium text-indigo-200">Online assessment</p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">MCQ Test</h2>
          <div className="mt-4 flex flex-wrap gap-2 text-sm">
            {['10 questions', '10 minutes', '1 mark each'].map((chip) => (
              <span key={chip} className="rounded-full bg-white/15 px-3 py-1">
                {chip}
              </span>
            ))}
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-4">
            <Button variant="secondary" onClick={start} loading={starting} className="px-5 py-3 text-indigo-700 ring-0">
              {canResume ? 'Resume test' : 'Start test'}
              <span aria-hidden="true">→</span>
            </Button>
            {canResume && (
              <p className="text-sm text-indigo-100">
                <span className="font-mono font-semibold tabular-nums text-white">{formatClock(remaining)}</span> left ·{' '}
                {active.answered}/{active.total} answered
              </p>
            )}
          </div>
          {startError && (
            <p role="alert" className="relative mt-4 rounded-lg bg-white/15 px-3 py-2 text-sm">
              {startError}
            </p>
          )}
        </section>

        <Card className="p-6">
          <h2 className="font-semibold">Before you start</h2>
          <ul className="mt-3 space-y-2.5 text-sm text-slate-600">
            {RULES.map((rule) => (
              <li key={rule} className="flex gap-2.5">
                <svg viewBox="0 0 20 20" fill="currentColor" className="mt-0.5 size-4 shrink-0 text-indigo-500" aria-hidden="true">
                  <path fillRule="evenodd" d="M16.7 5.3a1 1 0 010 1.4l-8 8a1 1 0 01-1.4 0l-4-4a1 1 0 111.4-1.4L8 12.58l7.3-7.3a1 1 0 011.4 0z" clipRule="evenodd" />
                </svg>
                {rule}
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <Card>
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="font-semibold">Recent results</h2>
            {best !== null && <p className="text-xs text-slate-500">Best score: {best}%</p>}
          </div>
          {history.length > 0 && (
            <Link to="/history" className="text-sm font-semibold text-indigo-600 hover:text-indigo-700">
              View all
            </Link>
          )}
        </div>
        {history.length === 0 ? (
          <p className="px-6 py-10 text-center text-sm text-slate-500">No attempts yet. Your results will show up here.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {history.slice(0, 3).map((h) => (
              <li key={h.id}>
                <Link to={`/result/${h.id}`} className="flex items-center justify-between gap-4 px-6 py-4 transition hover:bg-slate-50">
                  <div>
                    <p className="text-sm font-medium">{formatDateTime(h.submittedAt)}</p>
                    <p className="text-xs text-slate-500">{h.timedOut ? 'Auto-submitted (time up)' : 'Submitted'}</p>
                  </div>
                  <p className="text-sm font-semibold tabular-nums">
                    {h.score}/{h.total} <span className="font-normal text-slate-500">· {percent(h.score, h.total)}%</span>
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
