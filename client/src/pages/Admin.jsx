import { useCallback, useEffect, useMemo, useState } from 'react';
import Modal from '../components/Modal';
import { Alert, Button, Card, ErrorState, PageLoader, RichText } from '../components/ui';
import { api } from '../lib/api';

const LETTERS = ['A', 'B', 'C', 'D'];
const MIN_QUESTIONS = 10;

export default function Admin() {
  const [questions, setQuestions] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState(null); // null = closed, {} = new, question = edit
  const [deleting, setDeleting] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(() => {
    setLoadError('');
    api('/admin/questions')
      .then(({ questions: list }) => setQuestions(list))
      .catch((err) => setLoadError(err.message));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!notice) return undefined;
    const id = setTimeout(() => setNotice(''), 3000);
    return () => clearTimeout(id);
  }, [notice]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!questions || !q) return questions ?? [];
    return questions.filter((item) => [item.text, ...item.options].some((s) => s.toLowerCase().includes(q)));
  }, [questions, query]);

  const handleSaved = (saved, isNew) => {
    setQuestions((list) => (isNew ? [saved, ...list] : list.map((q) => (q.id === saved.id ? saved : q))));
    setEditing(null);
    setNotice(isNew ? 'Question added' : 'Question updated');
  };

  const confirmDelete = async () => {
    setDeleteBusy(true);
    setDeleteError('');
    try {
      await api(`/admin/questions/${deleting.id}`, { method: 'DELETE' });
      setQuestions((list) => list.filter((q) => q.id !== deleting.id));
      setDeleting(null);
      setNotice('Question deleted');
    } catch (err) {
      setDeleteError(err.message);
    } finally {
      setDeleteBusy(false);
    }
  };

  if (loadError) return <ErrorState message={loadError} onRetry={load} />;
  if (!questions) return <PageLoader />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Question bank</h1>
          <p className="mt-1 text-sm text-slate-600">
            {questions.length} question{questions.length === 1 ? '' : 's'} · each test picks {MIN_QUESTIONS} at random
          </p>
        </div>
        <Button onClick={() => setEditing({})}>
          <span aria-hidden="true" className="text-lg leading-none">+</span> Add question
        </Button>
      </div>

      {questions.length < MIN_QUESTIONS && (
        <Alert tone="warning">
          Students need at least {MIN_QUESTIONS} questions to start a test. Add {MIN_QUESTIONS - questions.length} more.
        </Alert>
      )}
      {notice && <Alert tone="success">{notice}</Alert>}

      {questions.length > 0 && (
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search questions or options…"
          aria-label="Search questions"
          className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm shadow-sm placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 sm:max-w-sm"
        />
      )}

      {questions.length === 0 ? (
        <Card className="px-6 py-14 text-center">
          <p className="font-medium">No questions yet</p>
          <p className="mt-1 text-sm text-slate-500">Add your first question to get started.</p>
        </Card>
      ) : filtered.length === 0 ? (
        <p className="py-10 text-center text-sm text-slate-500">No questions match “{query}”.</p>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {filtered.map((q) => (
            <li key={q.id}>
              <Card className="flex h-full flex-col p-5">
                <p className="font-medium leading-relaxed">
                  <RichText text={q.text} />
                </p>
                <ul className="mt-3 flex-1 space-y-1.5">
                  {q.options.map((option, i) => (
                    <li
                      key={i}
                      className={`flex items-center gap-2 rounded-md px-2.5 py-1.5 text-sm ${
                        i === q.correctIndex ? 'bg-emerald-50 font-medium text-emerald-800' : 'text-slate-600'
                      }`}
                    >
                      <span className="w-4 font-semibold opacity-60">{LETTERS[i]}</span>
                      <span className="flex-1">
                        <RichText text={option} />
                      </span>
                      {i === q.correctIndex && <span className="text-xs">Correct</span>}
                    </li>
                  ))}
                </ul>
                <div className="mt-4 flex justify-end gap-2 border-t border-slate-100 pt-3">
                  <Button variant="ghost" className="py-1.5" onClick={() => setEditing(q)}>
                    Edit
                  </Button>
                  <Button
                    variant="ghost"
                    className="py-1.5 text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                    onClick={() => {
                      setDeleteError('');
                      setDeleting(q);
                    }}
                  >
                    Delete
                  </Button>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}

      {editing && (
        <QuestionForm
          initial={editing.id ? editing : null}
          onCancel={() => setEditing(null)}
          onSaved={handleSaved}
        />
      )}

      <Modal
        open={!!deleting}
        onClose={() => !deleteBusy && setDeleting(null)}
        title="Delete question?"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleting(null)} disabled={deleteBusy}>
              Cancel
            </Button>
            <Button variant="danger" onClick={confirmDelete} loading={deleteBusy}>
              Delete
            </Button>
          </>
        }
      >
        <div className="space-y-3 text-sm text-slate-600">
          {deleteError && <Alert>{deleteError}</Alert>}
          <p className="font-medium text-slate-900">{deleting && <RichText text={deleting.text} />}</p>
          <p>It won't appear in new tests. Past results that used it stay unchanged.</p>
        </div>
      </Modal>
    </div>
  );
}

function QuestionForm({ initial, onCancel, onSaved }) {
  const [text, setText] = useState(initial?.text ?? '');
  const [options, setOptions] = useState(initial?.options ?? ['', '', '', '']);
  const [correctIndex, setCorrectIndex] = useState(initial?.correctIndex ?? null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const validate = () => {
    if (!text.trim()) return 'Question text is required';
    if (options.some((o) => !o.trim())) return 'All 4 options are required';
    if (new Set(options.map((o) => o.trim().toLowerCase())).size !== 4) return 'Options must all be different';
    if (correctIndex === null) return 'Select the correct option';
    return '';
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const problem = validate();
    if (problem) return setError(problem);

    setSaving(true);
    setError('');
    const body = { text: text.trim(), options: options.map((o) => o.trim()), correctIndex };
    try {
      const { question } = initial
        ? await api(`/admin/questions/${initial.id}`, { method: 'PUT', body })
        : await api('/admin/questions', { method: 'POST', body });
      onSaved(question, !initial);
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      wide
      onClose={() => !saving && onCancel()}
      title={initial ? 'Edit question' : 'Add question'}
      footer={
        <>
          <Button variant="secondary" onClick={onCancel} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form="question-form" loading={saving}>
            {initial ? 'Save changes' : 'Add question'}
          </Button>
        </>
      }
    >
      <form id="question-form" onSubmit={handleSubmit} className="space-y-5" noValidate>
        {error && <Alert>{error}</Alert>}
        <div>
          <label htmlFor="q-text" className="block text-sm font-medium text-slate-700">
            Question
          </label>
          <textarea
            id="q-text"
            rows={3}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setError('');
            }}
            placeholder="e.g. Which HTTP status code means Not Found?"
            className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm shadow-sm placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
          <p className="mt-1 text-xs text-slate-500">Wrap code in `backticks` to show it as code.</p>
        </div>

        <fieldset>
          <legend className="text-sm font-medium text-slate-700">Options (select the correct one)</legend>
          <div className="mt-2 space-y-2">
            {options.map((option, i) => (
              <div
                key={i}
                className={`flex items-center gap-3 rounded-lg border px-3 py-2 transition ${
                  correctIndex === i ? 'border-emerald-400 bg-emerald-50' : 'border-slate-300'
                }`}
              >
                <input
                  type="radio"
                  name="correct"
                  checked={correctIndex === i}
                  onChange={() => {
                    setCorrectIndex(i);
                    setError('');
                  }}
                  aria-label={`Option ${LETTERS[i]} is correct`}
                  className="size-4 accent-emerald-600"
                />
                <span className="w-4 text-sm font-semibold text-slate-500">{LETTERS[i]}</span>
                <input
                  type="text"
                  value={option}
                  onChange={(e) => {
                    setOptions((opts) => opts.map((o, j) => (j === i ? e.target.value : o)));
                    setError('');
                  }}
                  placeholder={`Option ${LETTERS[i]}`}
                  aria-label={`Option ${LETTERS[i]}`}
                  className="min-w-0 flex-1 bg-transparent py-1 text-sm placeholder:text-slate-400 focus:outline-none"
                />
              </div>
            ))}
          </div>
        </fieldset>
      </form>
    </Modal>
  );
}
