import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import Modal from '../components/Modal';
import { Alert, Button, Card, ErrorState, PageLoader, RichText, Spinner, buttonClass } from '../components/ui';
import { api } from '../lib/api';
import { formatClock } from '../lib/format';
import { useCountdown } from '../lib/hooks';

const LETTERS = ['A', 'B', 'C', 'D'];
const currentKey = (attemptId) => `mcq:${attemptId}:current`;

export default function Test() {
  const navigate = useNavigate();
  const [attempt, setAttempt] = useState(null); // { id, questions[{id,text,options}], expiresAt, ... } - no answers key
  const [clockOffset, setClockOffset] = useState(0);
  const [answers, setAnswers] = useState([]);
  const [current, setCurrent] = useState(0);
  const [loadError, setLoadError] = useState(null);
  const [saveStatus, setSaveStatus] = useState({ state: 'idle', message: '' });
  const [submitError, setSubmitError] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const saveQueue = useRef(Promise.resolve()); // answer saves run one after another, in click order
  const pendingSaves = useRef(0);
  const locked = useRef(false); // true once submitting: no more answer changes

  // Gets the running attempt from the server (also after a refresh): same
  // questions, same saved answers, same expiresAt. This page never starts a
  // test itself; the Start button does (see useStartTest).
  const load = useCallback(() => {
    setLoadError(null);
    api('/test/current')
      .then(({ attempt: a, lastAttemptId }) => {
        if (!a) {
          // Nothing running: time ran out (the server auto-submitted it) or it
          // was already submitted. Show that result rather than a new test.
          navigate(lastAttemptId ? `/result/${lastAttemptId}` : '/dashboard', { replace: true });
          return;
        }
        setClockOffset(new Date(a.serverTime) - Date.now());
        setAnswers(a.answers);
        const saved = Number(sessionStorage.getItem(currentKey(a.id)));
        setCurrent(Number.isInteger(saved) && saved >= 0 && saved < a.questions.length ? saved : 0);
        setAttempt(a);
      })
      .catch((err) => setLoadError(err));
  }, [navigate]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (attempt) sessionStorage.setItem(currentKey(attempt.id), String(current));
  }, [attempt, current]);

  const remaining = useCountdown(attempt?.expiresAt, clockOffset);
  const timeUp = remaining === 0;

  const goToResult = useCallback(
    (attemptId) => {
      locked.current = true;
      sessionStorage.removeItem(currentKey(attemptId));
      navigate(`/result/${attemptId}`, { replace: true });
    },
    [navigate]
  );

  const submit = useCallback(async () => {
    if (!attempt || locked.current) return;
    locked.current = true;
    setConfirmOpen(false);
    setSubmitting(true);
    setSubmitError('');

    await saveQueue.current; // let the last clicked answer reach the server first

    try {
      await api(`/test/${attempt.id}/submit`, { method: 'POST' });
      goToResult(attempt.id);
    } catch (err) {
      // 409 = already submitted (another tab, or the server auto-submitted it)
      if (err.status === 409) return goToResult(attempt.id);
      locked.current = false;
      setSubmitting(false);
      setSubmitError(err.message);
    }
  }, [attempt, goToResult]);

  // Time's up -> submit automatically
  useEffect(() => {
    if (timeUp) submit();
  }, [timeUp, submit]);

  const selectAnswer = (qIndex, value) => {
    if (locked.current || timeUp) return;
    const previous = answers[qIndex];
    if (previous === value) return;

    setAnswers((prev) => prev.map((a, i) => (i === qIndex ? value : a))); // optimistic
    const questionId = attempt.questions[qIndex].id;
    pendingSaves.current += 1;
    setSaveStatus({ state: 'saving', message: '' });

    saveQueue.current = saveQueue.current.then(async () => {
      try {
        await api(`/test/${attempt.id}/answer`, { method: 'PUT', body: { questionId, selectedIndex: value } });
        pendingSaves.current -= 1;
        if (pendingSaves.current === 0) setSaveStatus({ state: 'saved', message: '' });
      } catch (err) {
        pendingSaves.current -= 1;
        if (err.status === 409) return goToResult(attempt.id); // time up / already submitted
        // Undo the optimistic change so the screen matches what the server has
        setAnswers((prev) => prev.map((a, i) => (i === qIndex && a === value ? previous : a)));
        setSaveStatus({ state: 'error', message: err.message });
      }
    });
  };

  if (loadError) {
    return (
      <ErrorState message={loadError.message} onRetry={load}>
        <Link to="/dashboard" className={buttonClass('secondary')}>
          Back to dashboard
        </Link>
      </ErrorState>
    );
  }
  if (!attempt) return <PageLoader label="Preparing your test…" />;

  const total = attempt.questions.length;
  const question = attempt.questions[current];
  const answeredCount = answers.filter((a) => a !== null).length;
  const unanswered = total - answeredCount;
  const isLast = current === total - 1;
  const disabled = timeUp || submitting;

  return (
    <div className="space-y-4">
      {/* Top bar: progress + timer, sticks under the navbar */}
      <div className="sticky top-14 z-20 -mx-4 -mt-6 border-b border-slate-200 bg-slate-50/95 px-4 py-3 backdrop-blur sm:mx-0 sm:mt-0 sm:rounded-2xl sm:border sm:bg-white sm:px-5 sm:shadow-sm">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold">
              Question {current + 1} <span className="font-normal text-slate-500">of {total}</span>
            </p>
            <SaveIndicator status={saveStatus} />
          </div>
          <TimerPill remaining={remaining} />
        </div>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-200" aria-hidden="true">
          <div className="h-full rounded-full bg-indigo-600 transition-all duration-300" style={{ width: `${(answeredCount / total) * 100}%` }} />
        </div>
      </div>

      {submitError && (
        <Alert className="flex flex-wrap items-center justify-between gap-3">
          <span>Could not submit: {submitError}</span>
          <Button variant="danger" onClick={submit} className="py-1.5">
            Try again
          </Button>
        </Alert>
      )}

      <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
        {/* Question */}
        <Card className="flex-1 p-5 sm:p-7">
          <p className="text-xs font-semibold uppercase tracking-wide text-indigo-600">Question {current + 1}</p>
          <h1 className="mt-2 text-lg font-semibold leading-relaxed text-slate-900 sm:text-xl">
            <RichText text={question.text} />
          </h1>

          <div className="mt-6 space-y-3" role="radiogroup" aria-label={`Options for question ${current + 1}`}>
            {question.options.map((option, i) => {
              const selected = answers[current] === i;
              return (
                <button
                  key={i}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  disabled={disabled}
                  onClick={() => selectAnswer(current, i)}
                  className={`flex w-full items-center gap-3 rounded-xl border-2 px-4 py-3.5 text-left transition disabled:cursor-not-allowed ${
                    selected ? 'border-indigo-600 bg-indigo-50' : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <span
                    className={`flex size-8 shrink-0 items-center justify-center rounded-lg text-sm font-semibold transition ${
                      selected ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {LETTERS[i]}
                  </span>
                  <span className="text-[0.95rem] text-slate-800">
                    <RichText text={option} />
                  </span>
                </button>
              );
            })}
          </div>

          <div className="mt-3 h-6">
            {answers[current] !== null && !disabled && (
              <button
                type="button"
                onClick={() => selectAnswer(current, null)}
                className="text-sm text-slate-500 underline-offset-2 hover:text-slate-800 hover:underline"
              >
                Clear answer
              </button>
            )}
          </div>

          <div className="mt-4 flex items-center justify-between gap-3 border-t border-slate-200 pt-5">
            <Button variant="secondary" onClick={() => setCurrent((c) => c - 1)} disabled={current === 0}>
              <span aria-hidden="true">←</span> Previous
            </Button>
            {isLast ? (
              <Button onClick={() => setConfirmOpen(true)} disabled={disabled}>
                Finish test
              </Button>
            ) : (
              <Button onClick={() => setCurrent((c) => c + 1)}>
                Next <span aria-hidden="true">→</span>
              </Button>
            )}
          </div>
        </Card>

        {/* Question panel: right column on desktop, below the question on mobile */}
        <Card className="w-full p-5 lg:sticky lg:top-40 lg:w-72 lg:shrink-0">
          <div className="flex items-baseline justify-between">
            <h2 className="text-sm font-semibold">Questions</h2>
            <p className="text-xs text-slate-500">
              {answeredCount}/{total} answered
            </p>
          </div>
          <div className="mt-4 grid grid-cols-5 gap-2">
            {attempt.questions.map((q, i) => {
              const answered = answers[i] !== null;
              const isCurrent = i === current;
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setCurrent(i)}
                  aria-label={`Question ${i + 1}, ${answered ? 'answered' : 'not answered'}`}
                  aria-current={isCurrent ? 'step' : undefined}
                  className={`aspect-square rounded-lg text-sm font-semibold transition ${
                    answered ? 'bg-indigo-600 text-white hover:bg-indigo-700' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  } ${isCurrent ? 'ring-2 ring-indigo-600 ring-offset-2' : ''}`}
                >
                  {i + 1}
                </button>
              );
            })}
          </div>
          <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
            <span className="flex items-center gap-1.5">
              <span className="size-3 rounded bg-indigo-600" /> Answered
            </span>
            <span className="flex items-center gap-1.5">
              <span className="size-3 rounded bg-slate-200" /> Not answered
            </span>
          </div>
          <Button className="mt-5 w-full" onClick={() => setConfirmOpen(true)} disabled={disabled}>
            Submit test
          </Button>
        </Card>
      </div>

      <Modal
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Submit your test?"
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmOpen(false)}>
              Keep working
            </Button>
            <Button onClick={submit}>Submit test</Button>
          </>
        }
      >
        <div className="space-y-3 text-sm text-slate-600">
          <p>
            You have answered <strong className="text-slate-900">{answeredCount}</strong> of {total} questions.
          </p>
          {unanswered > 0 && (
            <Alert tone="warning">
              {unanswered} question{unanswered > 1 ? 's are' : ' is'} unanswered and will score 0.
            </Alert>
          )}
          <p>You can't change your answers after submitting.</p>
        </div>
      </Modal>

      {submitting && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-white/80 backdrop-blur-sm">
          <div className="flex flex-col items-center gap-3 text-center">
            <Spinner className="size-8 text-indigo-600" />
            <p className="font-semibold">{timeUp ? "Time's up! Submitting your answers…" : 'Submitting your test…'}</p>
          </div>
        </div>
      )}
    </div>
  );
}

function TimerPill({ remaining }) {
  const ms = remaining ?? 0;
  const tone =
    ms <= 60_000
      ? 'bg-rose-50 text-rose-700 ring-rose-200'
      : ms <= 120_000
        ? 'bg-amber-50 text-amber-800 ring-amber-200'
        : 'bg-slate-100 text-slate-800 ring-slate-200';

  return (
    <div
      role="timer"
      aria-label={`Time remaining ${formatClock(ms)}`}
      className={`flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 ring-1 ring-inset ${tone}`}
    >
      <svg viewBox="0 0 20 20" fill="currentColor" className="size-4" aria-hidden="true">
        <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm.75-13a.75.75 0 00-1.5 0v5c0 .2.08.39.22.53l3 3a.75.75 0 101.06-1.06l-2.78-2.78V5z" clipRule="evenodd" />
      </svg>
      <span className="font-mono text-base font-semibold tabular-nums">{formatClock(ms)}</span>
    </div>
  );
}

function SaveIndicator({ status }) {
  if (status.state === 'saving') {
    return <p className="text-xs text-slate-500">Saving…</p>;
  }
  if (status.state === 'saved') {
    return <p className="text-xs text-emerald-600">All answers saved</p>;
  }
  if (status.state === 'error') {
    return (
      <p className="truncate text-xs text-rose-600" title={status.message}>
        Last answer not saved: {status.message}
      </p>
    );
  }
  return <p className="text-xs text-slate-500">Answers save automatically</p>;
}
