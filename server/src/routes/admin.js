import { Router } from 'express';
import { Question } from '../models/Question.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { HttpError } from '../utils/httpError.js';

const router = Router();

// Every route below: logged in AND role === 'admin'
router.use(requireAuth, requireRole('admin'));

// Basic type checks here; length, emptiness, duplicates and range are
// enforced by the Question schema validators.
function readQuestionBody(body = {}) {
  const { text, options, correctIndex } = body;
  if (typeof text !== 'string') throw new HttpError(400, 'Question text is required');
  if (!Array.isArray(options) || !options.every((o) => typeof o === 'string')) {
    throw new HttpError(400, 'Exactly 4 options are required');
  }
  if (!Number.isInteger(correctIndex)) throw new HttpError(400, 'Correct option is required');
  return { text, options, correctIndex };
}

const toAdminJSON = (q) => ({
  id: q.id,
  text: q.text,
  options: q.options,
  correctIndex: q.correctIndex,
  createdAt: q.createdAt,
  updatedAt: q.updatedAt,
});

router.get('/questions', async (req, res) => {
  const questions = await Question.find().sort({ createdAt: -1 });
  res.json({ questions: questions.map(toAdminJSON) });
});

router.post('/questions', async (req, res) => {
  const question = await Question.create(readQuestionBody(req.body));
  res.status(201).json({ question: toAdminJSON(question) });
});

router.put('/questions/:id', async (req, res) => {
  const data = readQuestionBody(req.body);
  const question = await Question.findById(req.params.id);
  if (!question) throw new HttpError(404, 'Question not found');

  question.set(data);
  await question.save(); // runs all schema validators
  res.json({ question: toAdminJSON(question) });
});

// Safe for history: attempts store their own copy of each question.
router.delete('/questions/:id', async (req, res) => {
  const question = await Question.findByIdAndDelete(req.params.id);
  if (!question) throw new HttpError(404, 'Question not found');
  res.status(204).end();
});

export default router;
