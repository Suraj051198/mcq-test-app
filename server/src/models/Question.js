import mongoose from 'mongoose';

const questionSchema = new mongoose.Schema(
  {
    text: {
      type: String,
      required: [true, 'Question text is required'],
      trim: true,
      maxlength: [1000, 'Question text is too long'],
    },
    options: {
      type: [{ type: String, trim: true, maxlength: [300, 'Option is too long'] }],
      validate: [
        {
          validator: (opts) => opts.length === 4 && opts.every((o) => o.length > 0),
          message: 'Exactly 4 non-empty options are required',
        },
        {
          validator: (opts) => new Set(opts.map((o) => o.toLowerCase())).size === opts.length,
          message: 'Options must all be different',
        },
      ],
    },
    correctIndex: {
      type: Number,
      required: [true, 'Correct option is required'],
      min: [0, 'Correct option must be between 1 and 4'],
      max: [3, 'Correct option must be between 1 and 4'],
      validate: { validator: Number.isInteger, message: 'Correct option must be between 1 and 4' },
    },
  },
  { timestamps: true }
);

export const Question = mongoose.model('Question', questionSchema);
