import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route } from 'react-router';
import { describe, expect, it } from 'vitest';
import Test from '../pages/Test';
import { STUDENT, ShowPath, apiCalls, loginAs, mockApi, renderAt } from './utils';

const questions = Array.from({ length: 10 }, (_, i) => ({
  id: `q${i}`,
  text: `Question text ${i + 1}?`,
  options: ['Alpha', 'Beta', 'Gamma', 'Delta'],
}));

function makeAttempt({ msLeft = 10 * 60 * 1000, answers = Array(10).fill(null) } = {}) {
  const now = Date.now();
  return {
    id: 'att1',
    status: 'in_progress',
    startedAt: new Date(now).toISOString(),
    expiresAt: new Date(now + msLeft).toISOString(),
    serverTime: new Date(now).toISOString(),
    questions,
    answers,
  };
}

function setup({
  current = { attempt: makeAttempt() },
  onAnswer = () => [200, { ok: true }],
  onSubmit = () => [200, { id: 'att1', score: 1, total: 10 }],
} = {}) {
  loginAs(STUDENT);
  const fetchMock = mockApi(({ method, path, body }) => {
    if (method === 'GET' && path === '/test/current') return [200, current];
    if (method === 'PUT' && path === '/test/att1/answer') return onAnswer(body);
    if (method === 'POST' && path === '/test/att1/submit') return onSubmit();
    return undefined;
  });
  renderAt(
    '/test',
    <>
      <Route path="/test" element={<Test />} />
      <Route path="/result/:id" element={<ShowPath />} />
      <Route path="/dashboard" element={<ShowPath />} />
    </>
  );
  return { fetchMock, user: userEvent.setup() };
}

const option = (name) => screen.getByRole('radio', { name: new RegExp(name) });

describe('Test page', () => {
  it('shows the first question, the timer and an empty question panel', async () => {
    setup();
    expect(await screen.findByText('Question text 1?')).toBeInTheDocument();
    expect(screen.getByRole('timer')).toHaveTextContent(/10:00|09:5\d/);
    expect(screen.getByText('0/10 answered')).toBeInTheDocument();
    expect(screen.getAllByRole('radio')).toHaveLength(4);
  });

  it('saves the answer as soon as an option is clicked', async () => {
    const { user, fetchMock } = setup();
    await screen.findByText('Question text 1?');

    await user.click(option('Beta'));

    expect(await screen.findByText('All answers saved')).toBeInTheDocument();
    expect(option('Beta')).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByText('1/10 answered')).toBeInTheDocument();
    expect(apiCalls(fetchMock)).toContainEqual({
      method: 'PUT',
      path: '/test/att1/answer',
      body: { questionId: 'q0', selectedIndex: 1 },
    });
  });

  it('clearing an answer sends null', async () => {
    const { user, fetchMock } = setup({ current: { attempt: makeAttempt({ answers: [2, ...Array(9).fill(null)] }) } });
    await screen.findByText('Question text 1?');
    await user.click(screen.getByRole('button', { name: 'Clear answer' }));
    await screen.findByText('All answers saved');
    expect(apiCalls(fetchMock).at(-1).body).toEqual({ questionId: 'q0', selectedIndex: null });
    expect(screen.getByText('0/10 answered')).toBeInTheDocument();
  });

  it('Next, Previous and the question panel move between questions', async () => {
    const { user } = setup();
    await screen.findByText('Question text 1?');
    expect(screen.getByRole('button', { name: /Previous/ })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: /Next/ }));
    expect(screen.getByText('Question text 2?')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Previous/ }));
    expect(screen.getByText('Question text 1?')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Question 10, not answered' }));
    expect(screen.getByText('Question text 10?')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Finish test' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Next/ })).not.toBeInTheDocument();
  });

  it('asks for confirmation, warns about unanswered questions, then submits after the answer is saved', async () => {
    const { user, fetchMock } = setup();
    await screen.findByText('Question text 1?');
    await user.click(option('Alpha'));

    await user.click(screen.getByRole('button', { name: 'Submit test' }));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent('1 of 10');
    expect(dialog).toHaveTextContent('9 questions are unanswered');

    await user.click(within(dialog).getByRole('button', { name: 'Submit test' }));

    expect(await screen.findByTestId('path')).toHaveTextContent('/result/att1');
    const calls = apiCalls(fetchMock).map((c) => `${c.method} ${c.path}`);
    expect(calls.indexOf('PUT /test/att1/answer')).toBeLessThan(calls.indexOf('POST /test/att1/submit'));
  });

  it('"Keep working" closes the dialog without submitting', async () => {
    const { user, fetchMock } = setup();
    await screen.findByText('Question text 1?');
    await user.click(screen.getByRole('button', { name: 'Submit test' }));
    await user.click(screen.getByRole('button', { name: 'Keep working' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(apiCalls(fetchMock).some((c) => c.method === 'POST')).toBe(false);
  });

  it('after a refresh, restores the saved answers and the question the student was on', async () => {
    sessionStorage.setItem('mcq:att1:current', '4');
    const answers = Array(10).fill(null);
    answers[4] = 2;
    setup({ current: { attempt: makeAttempt({ answers }) } });
    expect(await screen.findByText('Question text 5?')).toBeInTheDocument();
    expect(option('Gamma')).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByText('1/10 answered')).toBeInTheDocument();
  });

  it('submits automatically when the timer reaches zero', async () => {
    const { fetchMock } = setup({ current: { attempt: makeAttempt({ msLeft: 1200 }) } });
    expect(await screen.findByTestId('path', {}, { timeout: 5000 })).toHaveTextContent('/result/att1');
    expect(apiCalls(fetchMock)).toContainEqual({ method: 'POST', path: '/test/att1/submit', body: undefined });
  });

  it('opens the result if the server says time is up while saving (409)', async () => {
    const { user } = setup({ onAnswer: () => [409, { message: 'Time is up. Your test has been submitted.' }] });
    await screen.findByText('Question text 1?');
    await user.click(option('Delta'));
    expect(await screen.findByTestId('path')).toHaveTextContent('/result/att1');
  });

  it('undoes the selection and shows an error if saving fails', async () => {
    const { user } = setup({ onAnswer: () => [500, { message: 'Something went wrong' }] });
    await screen.findByText('Question text 1?');
    await user.click(option('Beta'));
    expect(await screen.findByText(/Last answer not saved/)).toBeInTheDocument();
    expect(option('Beta')).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByText('0/10 answered')).toBeInTheDocument();
  });

  it('REFRESH AFTER TIME UP: shows that result and never starts a new test', async () => {
    const { fetchMock } = setup({ current: { attempt: null, lastAttemptId: 'old1' } });
    expect(await screen.findByTestId('path')).toHaveTextContent('/result/old1');
    expect(apiCalls(fetchMock).some((c) => c.path === '/test/start')).toBe(false);
  });

  it('goes back to the dashboard when there is nothing to resume', async () => {
    setup({ current: { attempt: null, lastAttemptId: null } });
    expect(await screen.findByTestId('path')).toHaveTextContent('/dashboard');
  });
});
