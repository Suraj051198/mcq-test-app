import mongoose from 'mongoose';

// A frozen copy of a question taken when the test starts. `_id` is the
// original Question's id. Because it's a copy, editing or deleting the
// question later never changes or breaks a student's history.
const attemptQuestionSchema = new mongoose.Schema({
  text: { type: String, required: true },
  options: { type: [String], required: true },
  correctIndex: { type: Number, required: true },
});

const attemptSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    questions: { type: [attemptQuestionSchema], required: true },
    // answers[i] is the option picked for questions[i]; null = not answered
    answers: { type: [{ type: Number, min: 0, max: 3 }], default: [] },
    status: { type: String, enum: ['in_progress', 'submitted'], default: 'in_progress' },
    startedAt: { type: Date, required: true },
    // The source of truth for the timer. Saved once at start, so a page
    // refresh can't reset it; the frontend only displays expiresAt - now.
    expiresAt: { type: Date, required: true },
    submittedAt: { type: Date },
    score: { type: Number },
  },
  { timestamps: true }
);

// At most one in-progress attempt per user, enforced by MongoDB itself.
// If "Start test" is double-clicked, the second insert fails with E11000.
attemptSchema.index(
  { userId: 1 },
  {
    unique: true,
    partialFilterExpression: { status: 'in_progress' },
    name: 'one_active_attempt_per_user',
  }
);
attemptSchema.index({ userId: 1, status: 1, submittedAt: -1 }); // history query

export const Attempt = mongoose.model('Attempt', attemptSchema);
