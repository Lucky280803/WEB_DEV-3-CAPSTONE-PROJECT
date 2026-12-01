const mongoose = require('mongoose');

const questionSchema = new mongoose.Schema(
  {
    text: {
      type: String,
      required: [true, 'Question text is required'],
      trim: true,
      maxlength: 500,
    },
    topic: {
      type: String,
      required: [true, 'Question topic is required'],
      trim: true,
      maxlength: 100,
    },
    options: {
      type: [String],
      required: true,
      validate: {
        validator(arr) {
          return Array.isArray(arr) && arr.length >= 2 && arr.length <= 6 && arr.every((o) => typeof o === 'string' && o.trim().length > 0);
        },
        message: 'Each question must have between 2 and 6 non-empty options',
      },
    },
    correctOptionIndex: {
      type: Number,
      required: true,
      validate: {
        validator(val) {
          return Number.isInteger(val) && val >= 0 && this.options && val < this.options.length;
        },
        message: 'correctOptionIndex must reference a valid option',
      },
    },
  },
  { _id: true }
);

const quizSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Quiz title is required'],
      trim: true,
      maxlength: 140,
    },
    description: {
      type: String,
      trim: true,
      default: '',
      maxlength: 500,
    },
    topic: {
      type: String,
      required: [true, 'Quiz topic is required'],
      trim: true,
      maxlength: 100,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    questions: {
      type: [questionSchema],
      validate: {
        validator(arr) {
          return Array.isArray(arr) && arr.length >= 1;
        },
        message: 'A quiz must contain at least one question',
      },
    },
  },
  { timestamps: true }
);

const Quiz = mongoose.model('Quiz', quizSchema);

module.exports = { Quiz };
