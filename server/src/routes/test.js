import { Router } from 'express';
import { QUESTIONS_PER_TEST, TEST_DURATION_MS } from '../config/env.js';
import { Attempt } from '../models/Attempt.js';
import { Question } from '../models/Question.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import {
  finalizeExpiredAttempts,
  submitAttempt,
  toActiveView,
  toHistoryItem,
  toResultView,
} from '../services/attempts.js';
import { HttpError } from '../utils/httpError.js';

const router = Router();

router.use(requireAuth, requireRole('student'));

// POST /api/test/start
// Returns the running attempt if there is one (this is what makes refresh
// safe), otherwise creates a new one with 10 random questions.
router.post('/start', async (req, res) => {
  const userId = req.user._id;
  await finalizeExpiredAttempts(userId);

  const active = await Attempt.findOne({ userId, status: 'in_progress' });
  if (active) return res.json({ attempt: toActiveView(active) });

  const picked = await Question.aggregate([{ $sample: { size: QUESTIONS_PER_TEST } }]);
  if (picked.length < QUESTIONS_PER_TEST) {
    throw new HttpError(400, 'Not enough questions available yet. Please try again later.');
  }

  const now = new Date();
  let attempt;
  try {
    attempt = await Attempt.create({
      userId,
      questions: picked.map((q) => ({
        _id: q._id,
        text: q.text,
        options: q.options,
        correctIndex: q.correctIndex,
      })),
      answers: picked.map(() => null),
      startedAt: now,
      expiresAt: new Date(now.getTime() + TEST_DURATION_MS),
    });
  } catch (err) {
    // Two start requests raced; the unique partial index let only one insert win.
    if (err.code !== 11000) throw err;
    const winner = await Attempt.findOne({ userId, status: 'in_progress' });
    return res.json({ attempt: toActiveView(winner) });
  }

  res.status(201).json({ attempt: toActiveView(attempt) });
});

// GET /api/test/active (dashboard: show "Resume test" instead of "Start test")
router.get('/active', async (req, res) => {
  await finalizeExpiredAttempts(req.user._id);
  const attempt = await Attempt.findOne(
    { userId: req.user._id, status: 'in_progress' },
    { expiresAt: 1, answers: 1 }
  );
  res.json({
    attempt: attempt && {
      id: attempt.id,
      expiresAt: attempt.expiresAt,
      serverTime: new Date(),
      answered: attempt.answers.filter((a) => a !== null).length,
      total: attempt.answers.length,
    },
  });
});

// GET /api/test/current (the test page, on load and on refresh)
// Never creates a test. Returns the running attempt, or, if there is none
// (e.g. time ran out and it was just auto-submitted), the id of the latest
// result so the page can show it instead of silently starting a new test.
router.get('/current', async (req, res) => {
  const userId = req.user._id;
  await finalizeExpiredAttempts(userId);

  const active = await Attempt.findOne({ userId, status: 'in_progress' });
  if (active) return res.json({ attempt: toActiveView(active) });

  const last = await Attempt.findOne({ userId, status: 'submitted' }, { _id: 1 }).sort({ submittedAt: -1 });
  res.json({ attempt: null, lastAttemptId: last?.id ?? null });
});

// GET /api/test/history
router.get('/history', async (req, res) => {
  await finalizeExpiredAttempts(req.user._id);
  const attempts = await Attempt.find({ userId: req.user._id, status: 'submitted' })
    .select('score answers questions.correctIndex startedAt expiresAt submittedAt')
    .sort({ submittedAt: -1 });
  res.json({ attempts: attempts.map(toHistoryItem) });
});

// PUT /api/test/:id/answer  { questionId, selectedIndex }  (null clears the answer)
// Called every time the student picks an option.
router.put('/:id/answer', async (req, res) => {
  const { questionId, selectedIndex } = req.body ?? {};
  const validIndex = selectedIndex === null || (Number.isInteger(selectedIndex) && selectedIndex >= 0 && selectedIndex <= 3);
  if (!validIndex) throw new HttpError(400, 'selectedIndex must be 0-3 or null');

  const attempt = await Attempt.findOne(
    { _id: req.params.id, userId: req.user._id },
    { 'questions._id': 1, status: 1, expiresAt: 1 }
  );
  if (!attempt) throw new HttpError(404, 'Test not found');

  const index = attempt.questions.findIndex((q) => q._id.toString() === String(questionId));
  if (index === -1) throw new HttpError(400, 'Question is not part of this test');

  // The status + expiresAt conditions are re-checked inside the update itself,
  // so an answer can never land after submit or after the deadline.
  const { matchedCount } = await Attempt.updateOne(
    { _id: attempt._id, status: 'in_progress', expiresAt: { $gt: new Date() } },
    { $set: { [`answers.${index}`]: selectedIndex } }
  );

  if (matchedCount === 0) {
    if (attempt.status === 'submitted') throw new HttpError(409, 'Test already submitted');
    await finalizeExpiredAttempts(req.user._id);
    throw new HttpError(409, 'Time is up. Your test has been submitted.');
  }

  res.json({ ok: true });
});

// POST /api/test/:id/submit
router.post('/:id/submit', async (req, res) => {
  const attempt = await submitAttempt(req.params.id, req.user._id);
  if (!attempt) {
    const exists = await Attempt.exists({ _id: req.params.id, userId: req.user._id });
    if (!exists) throw new HttpError(404, 'Test not found');
    throw new HttpError(409, 'Test already submitted');
  }
  res.json({ id: attempt.id, score: attempt.score, total: attempt.questions.length });
});

// GET /api/test/:id/result (only after submission)
router.get('/:id/result', async (req, res) => {
  await finalizeExpiredAttempts(req.user._id);
  const attempt = await Attempt.findOne({ _id: req.params.id, userId: req.user._id });
  if (!attempt) throw new HttpError(404, 'Test not found');
  if (attempt.status !== 'submitted') {
    throw new HttpError(403, 'The result is available after you submit the test');
  }
  res.json({ result: toResultView(attempt) });
});

export default router;
