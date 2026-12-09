import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route } from 'react-router';
import { describe, expect, it } from 'vitest';
import Admin from '../pages/Admin';
import Result from '../pages/Result';
import { ADMIN, STUDENT, apiCalls, loginAs, mockApi, renderAt } from './utils';

// ------------------------------------------------------------------ Result
const result = {
  id: 'att1',
  score: 2,
  total: 4,
  startedAt: '2026-12-10T10:00:00.000Z',
  submittedAt: '2026-12-10T10:10:00.000Z',
  timeTakenMs: 600000,
  timedOut: true,
  questions: [
    { id: 'q1', text: 'Right one?', options: ['a', 'b', 'c', 'd'], correctIndex: 1, selectedIndex: 1 },
    { id: 'q2', text: 'Also right?', options: ['a', 'b', 'c', 'd'], correctIndex: 0, selectedIndex: 0 },
    { id: 'q3', text: 'Wrong one?', options: ['a', 'b', 'c', 'd'], correctIndex: 2, selectedIndex: 3 },
    { id: 'q4', text: 'Skipped?', options: ['a', 'b', 'c', 'd'], correctIndex: 3, selectedIndex: null },
  ],
};

function renderResult(response) {
  loginAs(STUDENT);
  mockApi(({ path }) => (path === '/test/att1/result' ? response : undefined));
  renderAt('/result/att1', <Route path="/result/:id" element={<Result />} />);
}

describe('Result page', () => {
  it('shows score, percentage, counts and the time-up notice', async () => {
    renderResult([200, { result }]);
    expect(await screen.findByText('50%')).toBeInTheDocument();
    expect(screen.getByText('Good job!')).toBeInTheDocument();
    expect(screen.getByText(/Time ran out/)).toBeInTheDocument();
    expect(screen.getByText(/Time taken 10m 0s/)).toBeInTheDocument();

    const stat = (label) => screen.getAllByText(label).find((el) => el.tagName === 'DT').parentElement;
    expect(stat('Correct')).toHaveTextContent('2');
    expect(stat('Wrong')).toHaveTextContent('1');
    expect(stat('Unanswered')).toHaveTextContent('1');
  });

  it('review marks each question as correct, wrong or not answered', async () => {
    renderResult([200, { result }]);
    const items = await screen.findAllByRole('listitem');
    const card = (text) => items.find((li) => li.textContent.includes(text) && li.querySelector('ul'));
    expect(card('Right one?')).toHaveTextContent('Correct');
    expect(card('Wrong one?')).toHaveTextContent('Wrong');
    expect(card('Wrong one?')).toHaveTextContent('Your answer');
    expect(card('Skipped?')).toHaveTextContent('Not answered');
    expect(screen.getAllByText('Your answer')).toHaveLength(3);
  });

  it("shows the server's message when the result is not available yet", async () => {
    renderResult([403, { message: 'The result is available after you submit the test' }]);
    expect(await screen.findByText('The result is available after you submit the test')).toBeInTheDocument();
  });
});

// ------------------------------------------------------------------ Admin
const existing = { id: 'a1', text: 'Existing question?', options: ['w', 'x', 'y', 'z'], correctIndex: 0 };

function renderAdmin() {
  loginAs(ADMIN);
  const fetchMock = mockApi(({ method, path, body }) => {
    if (method === 'GET' && path === '/admin/questions') return [200, { questions: [existing] }];
    if (method === 'POST' && path === '/admin/questions') return [201, { question: { id: 'new1', ...body } }];
    if (method === 'DELETE' && path === '/admin/questions/a1') return [204];
    return undefined;
  });
  renderAt('/admin', <Route path="/admin" element={<Admin />} />);
  return { fetchMock, user: userEvent.setup() };
}

async function openAddForm(user) {
  await screen.findByText('Existing question?');
  await user.click(screen.getByRole('button', { name: 'Add question' }));
  return screen.getByRole('dialog');
}

describe('Admin page', () => {
  it('lists questions and warns when there are fewer than 10', async () => {
    renderAdmin();
    expect(await screen.findByText('Existing question?')).toBeInTheDocument();
    expect(screen.getByText(/Students need at least 10 questions/)).toBeInTheDocument();
  });

  it('validates the form before sending anything', async () => {
    const { user, fetchMock } = renderAdmin();
    const dialog = await openAddForm(user);
    const save = () => user.click(within(dialog).getByRole('button', { name: 'Add question' }));

    await save();
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Question text is required');

    await user.type(within(dialog).getByLabelText('Question'), 'Pick one?');
    await save();
    expect(within(dialog).getByRole('alert')).toHaveTextContent('All 4 options are required');

    for (const [label, value] of [['Option A', 'Same'], ['Option B', 'same'], ['Option C', 'c'], ['Option D', 'd']]) {
      await user.type(within(dialog).getByLabelText(label, { exact: true }), value);
    }
    await save();
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Options must all be different');

    await user.clear(within(dialog).getByLabelText('Option B', { exact: true }));
    await user.type(within(dialog).getByLabelText('Option B', { exact: true }), 'b');
    await save();
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Select the correct option');

    expect(apiCalls(fetchMock).filter((c) => c.method === 'POST')).toHaveLength(0);
  });

  it('creates a question with trimmed values', async () => {
    const { user, fetchMock } = renderAdmin();
    const dialog = await openAddForm(user);
    await user.type(within(dialog).getByLabelText('Question'), '  Capital of France?  ');
    const values = ['  Paris ', 'Rome', 'Berlin', 'Madrid'];
    for (const [i, value] of values.entries()) {
      await user.type(within(dialog).getByLabelText(`Option ${'ABCD'[i]}`, { exact: true }), value);
    }
    await user.click(within(dialog).getByLabelText('Option A is correct'));
    await user.click(within(dialog).getByRole('button', { name: 'Add question' }));

    expect(await screen.findByText('Question added')).toBeInTheDocument();
    expect(screen.getByText('Capital of France?')).toBeInTheDocument();
    expect(apiCalls(fetchMock).find((c) => c.method === 'POST').body).toEqual({
      text: 'Capital of France?',
      options: ['Paris', 'Rome', 'Berlin', 'Madrid'],
      correctIndex: 0,
    });
  });

  it('deletes a question only after confirmation', async () => {
    const { user, fetchMock } = renderAdmin();
    await screen.findByText('Existing question?');
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = screen.getByRole('dialog');
    expect(apiCalls(fetchMock).some((c) => c.method === 'DELETE')).toBe(false);

    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
    expect(await screen.findByText('Question deleted')).toBeInTheDocument();
    expect(screen.queryByText('Existing question?')).not.toBeInTheDocument();
    expect(apiCalls(fetchMock)).toContainEqual({ method: 'DELETE', path: '/admin/questions/a1', body: undefined });
  });
});
