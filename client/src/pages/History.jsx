import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Alert, Button, Card, ErrorState, PageLoader } from '../components/ui';
import { api } from '../lib/api';
import { formatDateTime, formatDuration, percent } from '../lib/format';
import { useStartTest } from '../lib/useStartTest';

export default function History() {
  const [attempts, setAttempts] = useState(null);
  const [error, setError] = useState('');
  const { start, starting, error: startError } = useStartTest();

  const load = useCallback(() => {
    setError('');
    api('/test/history')
      .then(({ attempts: list }) => setAttempts(list))
      .catch((err) => setError(err.message));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!attempts) return <PageLoader />;

  const scores = attempts.map((a) => percent(a.score, a.total));
  const stats = [
    { label: 'Tests taken', value: attempts.length },
    { label: 'Best score', value: scores.length ? `${Math.max(...scores)}%` : '–' },
    {
      label: 'Average',
      value: scores.length ? `${Math.round(scores.reduce((s, x) => s + x, 0) / scores.length)}%` : '–',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Test history</h1>
          <p className="mt-1 text-sm text-slate-600">All your submitted attempts, newest first.</p>
        </div>
        <Button onClick={start} loading={starting}>
          Take a test
        </Button>
      </div>

      {startError && <Alert>{startError}</Alert>}

      <div className="grid grid-cols-3 gap-3 sm:gap-4">
        {stats.map((s) => (
          <Card key={s.label} className="p-4 sm:p-5">
            <p className="text-xs text-slate-500 sm:text-sm">{s.label}</p>
            <p className="mt-1 text-xl font-bold tabular-nums sm:text-2xl">{s.value}</p>
          </Card>
        ))}
      </div>

      <Card>
        {attempts.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <p className="font-medium">No attempts yet</p>
            <p className="mt-1 text-sm text-slate-500">Take your first test to see results here.</p>
          </div>
        ) : (
          <>
            <div className="hidden grid-cols-[1.5fr_1fr_1fr_1fr_auto] gap-4 border-b border-slate-200 px-6 py-3 text-xs font-medium uppercase tracking-wide text-slate-500 md:grid">
              <span>Date</span>
              <span>Score</span>
              <span>Time taken</span>
              <span>Status</span>
              <span className="sr-only">Action</span>
            </div>
            <ul className="divide-y divide-slate-100">
              {attempts.map((a) => {
                const pct = percent(a.score, a.total);
                return (
                  <li key={a.id}>
                    <Link
                      to={`/result/${a.id}`}
                      className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 px-6 py-4 transition hover:bg-slate-50 md:grid-cols-[1.5fr_1fr_1fr_1fr_auto]"
                    >
                      <span className="text-sm font-medium">{formatDateTime(a.submittedAt)}</span>
                      <span className="text-right text-sm font-semibold tabular-nums md:text-left">
                        {a.score}/{a.total}
                        <span className={`ml-2 font-normal ${pct >= 50 ? 'text-emerald-600' : 'text-rose-600'}`}>{pct}%</span>
                      </span>
                      <span className="text-xs text-slate-500 md:text-sm md:text-slate-700">{formatDuration(a.timeTakenMs)}</span>
                      <span className="text-right md:text-left">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                            a.timedOut ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {a.timedOut ? 'Time up' : 'Submitted'}
                        </span>
                      </span>
                      <span className="hidden text-sm font-semibold text-indigo-600 md:block">View →</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </Card>
    </div>
  );
}
