import { Attempt } from '../models/Attempt.js';

export const calculateScore = (attempt) =>
  attempt.questions.reduce((score, q, i) => score + (attempt.answers[i] === q.correctIndex ? 1 : 0), 0);

/**
 * Submits an attempt exactly once.
 *
 * The filter includes `status: 'in_progress'`, and MongoDB applies
 * findOneAndUpdate atomically, so if two submit requests arrive together
 * (double click, two tabs, timer + button) only one matches and flips the
 * status. The other gets null -> 409.
 */
export async function submitAttempt(attemptId, userId) {
  const attempt = await Attempt.findOneAndUpdate(
    { _id: attemptId, userId, status: 'in_progress' },
    { $set: { status: 'submitted', submittedAt: new Date() } },
    { returnDocument: 'after' }
  );
  if (!attempt) return null;

  // Answer saves require status 'in_progress', so the answers are frozen now
  // and this score is final.
  attempt.score = calculateScore(attempt);
  await Attempt.updateOne({ _id: attempt._id }, { $set: { score: attempt.score } });
  return attempt;
}

/**
 * Edge case: the student closed the browser and the time ran out. Nothing
 * submitted the attempt, so we do it on their next request (start, active,
 * history, result).
 */
export async function finalizeExpiredAttempts(userId) {
  const expired = await Attempt.find(
    { userId, status: 'in_progress', expiresAt: { $lte: new Date() } },
    { _id: 1 }
  );
  await Promise.all(expired.map((a) => submitAttempt(a._id, userId)));
}

// ---- Response shapes -------------------------------------------------------

/** While the test is running. Deliberately has NO correctIndex. */
export function toActiveView(attempt) {
  return {
    id: attempt.id,
    status: attempt.status,
    startedAt: attempt.startedAt,
    expiresAt: attempt.expiresAt,
    serverTime: new Date(), // lets the client correct for a wrong local clock
    questions: attempt.questions.map((q) => ({ id: q._id, text: q.text, options: q.options })),
    answers: attempt.answers,
  };
}

const timing = (attempt) => {
  const end = Math.min(attempt.submittedAt, attempt.expiresAt);
  return {
    timeTakenMs: Math.max(0, end - attempt.startedAt),
    timedOut: attempt.submittedAt >= attempt.expiresAt,
  };
};

/** Only after submission: includes the correct answers. */
export function toResultView(attempt) {
  return {
    id: attempt.id,
    score: attempt.score ?? calculateScore(attempt),
    total: attempt.questions.length,
    startedAt: attempt.startedAt,
    submittedAt: attempt.submittedAt,
    ...timing(attempt),
    questions: attempt.questions.map((q, i) => ({
      id: q._id,
      text: q.text,
      options: q.options,
      correctIndex: q.correctIndex,
      selectedIndex: attempt.answers[i] ?? null,
    })),
  };
}

export function toHistoryItem(attempt) {
  return {
    id: attempt.id,
    score: attempt.score ?? calculateScore(attempt),
    total: attempt.questions.length,
    startedAt: attempt.startedAt,
    submittedAt: attempt.submittedAt,
    ...timing(attempt),
  };
}
