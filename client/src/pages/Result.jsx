import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { Card, ErrorState, PageLoader, RichText, buttonClass } from '../components/ui';
import { api } from '../lib/api';
import { formatDateTime, formatDuration, percent } from '../lib/format';

const LETTERS = ['A', 'B', 'C', 'D'];

function verdictFor(pct) {
  if (pct >= 80) return { label: 'Excellent work!', ring: 'text-emerald-500' };
  if (pct >= 50) return { label: 'Good job!', ring: 'text-indigo-500' };
  return { label: 'Keep practising!', ring: 'text-amber-500' };
}

export default function Result() {
  const { id } = useParams();
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    setError('');
    api(`/test/${id}/result`)
      .then(({ result: r }) => setResult(r))
      .catch((err) => setError(err.message));
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  if (error) {
    return (
      <ErrorState message={error} onRetry={load}>
        <Link to="/dashboard" className={buttonClass('secondary')}>
          Back to dashboard
        </Link>
      </ErrorState>
    );
  }
  if (!result) return <PageLoader label="Loading your result…" />;

  const pct = percent(result.score, result.total);
  const verdict = verdictFor(pct);
  const skipped = result.questions.filter((q) => q.selectedIndex === null).length;
  const wrong = result.total - result.score - skipped;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Card className="p-6 sm:p-8">
        <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-center sm:gap-8">
          <ScoreRing pct={pct} className={verdict.ring} />
          <div className="text-center sm:text-left">
            <p className="text-sm font-medium text-slate-500">Your score</p>
            <p className="text-4xl font-bold tracking-tight tabular-nums">
              {result.score}
              <span className="text-2xl font-semibold text-slate-400">/{result.total}</span>
            </p>
            <p className="mt-1 font-semibold">{verdict.label}</p>
            <p className="mt-2 text-sm text-slate-500">
              {formatDateTime(result.submittedAt)} · Time taken {formatDuration(result.timeTakenMs)}
            </p>
            {result.timedOut && (
              <span className="mt-3 inline-block rounded-full bg-amber-100 px-3 py-1 text-xs font-medium text-amber-800">
                Time ran out, so the test was submitted automatically
              </span>
            )}
          </div>
        </div>

        <dl className="mt-6 grid grid-cols-3 divide-x divide-slate-200 rounded-xl border border-slate-200 text-center">
          <Stat label="Correct" value={result.score} className="text-emerald-600" />
          <Stat label="Wrong" value={wrong} className="text-rose-600" />
          <Stat label="Unanswered" value={skipped} className="text-slate-600" />
        </dl>

        <div className="mt-6 flex flex-col gap-2 sm:flex-row">
          <Link to="/dashboard" className={buttonClass('primary', 'sm:flex-1')}>
            Back to dashboard
          </Link>
          <Link to="/history" className={buttonClass('secondary', 'sm:flex-1')}>
            View all attempts
          </Link>
        </div>
      </Card>

      <section>
        <h2 className="mb-3 text-lg font-semibold">Review answers</h2>
        <ol className="space-y-4">
          {result.questions.map((q, i) => (
            <ReviewItem key={`${q.id}-${i}`} question={q} number={i + 1} />
          ))}
        </ol>
      </section>
    </div>
  );
}

function Stat({ label, value, className }) {
  return (
    <div className="px-2 py-3">
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className={`text-xl font-bold tabular-nums ${className}`}>{value}</dd>
    </div>
  );
}

function ScoreRing({ pct, className }) {
  const r = 52;
  const circumference = 2 * Math.PI * r;
  return (
    <div className="relative size-32 shrink-0">
      <svg viewBox="0 0 120 120" className="size-full -rotate-90" aria-hidden="true">
        <circle cx="60" cy="60" r={r} fill="none" strokeWidth="10" className="stroke-slate-100" />
        <circle
          cx="60"
          cy="60"
          r={r}
          fill="none"
          strokeWidth="10"
          strokeLinecap="round"
          stroke="currentColor"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - pct / 100)}
          className={`transition-[stroke-dashoffset] duration-700 ${className}`}
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-2xl font-bold tabular-nums">{pct}%</span>
    </div>
  );
}

function ReviewItem({ question, number }) {
  const { selectedIndex, correctIndex } = question;
  const status =
    selectedIndex === null
      ? { label: 'Not answered', className: 'bg-slate-100 text-slate-600' }
      : selectedIndex === correctIndex
        ? { label: 'Correct', className: 'bg-emerald-100 text-emerald-700' }
        : { label: 'Wrong', className: 'bg-rose-100 text-rose-700' };

  return (
    <li>
      <Card className="p-5">
        <div className="flex items-start justify-between gap-3">
          <p className="font-medium leading-relaxed">
            <span className="mr-1 text-slate-400">{number}.</span>
            <RichText text={question.text} />
          </p>
          <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${status.className}`}>{status.label}</span>
        </div>
        <ul className="mt-4 space-y-2">
          {question.options.map((option, i) => {
            const isCorrect = i === correctIndex;
            const isPicked = i === selectedIndex;
            const style = isCorrect
              ? 'border-emerald-300 bg-emerald-50'
              : isPicked
                ? 'border-rose-300 bg-rose-50'
                : 'border-slate-200';
            return (
              <li key={i} className={`flex items-center gap-3 rounded-lg border px-3 py-2.5 text-sm ${style}`}>
                <span className="w-4 font-semibold text-slate-500">{LETTERS[i]}</span>
                <span className="flex-1">
                  <RichText text={option} />
                </span>
                {isPicked && <span className="text-xs font-medium text-slate-600">Your answer</span>}
                {isCorrect && (
                  <svg viewBox="0 0 20 20" fill="currentColor" className="size-5 text-emerald-600" aria-label="Correct answer">
                    <path fillRule="evenodd" d="M16.7 5.3a1 1 0 010 1.4l-8 8a1 1 0 01-1.4 0l-4-4a1 1 0 111.4-1.4L8 12.58l7.3-7.3a1 1 0 011.4 0z" clipRule="evenodd" />
                  </svg>
                )}
                {isPicked && !isCorrect && (
                  <svg viewBox="0 0 20 20" fill="currentColor" className="size-5 text-rose-600" aria-label="Wrong answer">
                    <path d="M6.28 5.22a.75.75 0 00-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 101.06 1.06L10 11.06l3.72 3.72a.75.75 0 101.06-1.06L11.06 10l3.72-3.72a.75.75 0 00-1.06-1.06L10 8.94 6.28 5.22z" />
                  </svg>
                )}
              </li>
            );
          })}
        </ul>
      </Card>
    </li>
  );
}
