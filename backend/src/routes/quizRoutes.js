const express = require('express');
const { Quiz } = require('../models/Quiz');
const { authenticate } = require('../middleware/auth');
const { requireRoles } = require('../middleware/rbac');

const router = express.Router();

// All quiz CRUD routes require authentication and teacher/admin role (RBAC)
router.use(authenticate, requireRoles('teacher', 'admin'));

function normalizeQuestions(questions, defaultTopic) {
  if (!Array.isArray(questions) || questions.length === 0) {
    return { error: 'At least one question is required' };
  }

  const normalized = [];
  for (let i = 0; i < questions.length; i += 1) {
    const q = questions[i];
    const text = String(q?.text || '').trim();
    const topic = String(q?.topic || defaultTopic || '').trim();
    const options = Array.isArray(q?.options)
      ? q.options.map((o) => String(o || '').trim()).filter(Boolean)
      : [];
    const correctOptionIndex = Number(q?.correctOptionIndex);

    if (!text) {
      return { error: `Question ${i + 1}: text is required` };
    }
    if (!topic) {
      return { error: `Question ${i + 1}: topic is required` };
    }
    if (options.length < 2 || options.length > 6) {
      return { error: `Question ${i + 1}: provide between 2 and 6 non-empty options` };
    }
    if (!Number.isInteger(correctOptionIndex) || correctOptionIndex < 0 || correctOptionIndex >= options.length) {
      return { error: `Question ${i + 1}: valid correctOptionIndex is required` };
    }

    normalized.push({ text, topic, options, correctOptionIndex });
  }

  return { questions: normalized };
}

/**
 * GET /api/quizzes
 * List quizzes created by the teacher (or all quizzes for admin).
 */
router.get('/', async (req, res, next) => {
  try {
    const filter = req.user.role === 'admin' ? {} : { createdBy: req.user._id };
    const quizzes = await Quiz.find(filter)
      .populate('createdBy', 'name email role')
      .sort({ createdAt: -1 });
    return res.json({ quizzes });
  } catch (err) {
    return next(err);
  }
});

/**
 * POST /api/quizzes
 * Create a new quiz with questions, options, correct answer, and topic.
 */
router.post('/', async (req, res, next) => {
  try {
    const { title, description = '', topic, questions } = req.body;
    const cleanTitle = String(title || '').trim();
    const cleanTopic = String(topic || '').trim();

    if (!cleanTitle || !cleanTopic) {
      return res.status(400).json({ message: 'Quiz title and topic are required' });
    }

    const { error, questions: normalizedQuestions } = normalizeQuestions(questions, cleanTopic);
    if (error) {
      return res.status(400).json({ message: error });
    }

    const quiz = await Quiz.create({
      title: cleanTitle,
      description: String(description || '').trim(),
      topic: cleanTopic,
      createdBy: req.user._id,
      questions: normalizedQuestions,
    });

    return res.status(201).json({ quiz });
  } catch (err) {
    return next(err);
  }
});

/**
 * GET /api/quizzes/:id
 * Fetch a single quiz by ID (must be owner or admin).
 */
router.get('/:id', async (req, res, next) => {
  try {
    const quiz = await Quiz.findById(req.params.id).populate('createdBy', 'name email role');
    if (!quiz) {
      return res.status(404).json({ message: 'Quiz not found' });
    }
    if (req.user.role !== 'admin' && quiz.createdBy._id.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Forbidden: you do not own this quiz' });
    }
    return res.json({ quiz });
  } catch (err) {
    return next(err);
  }
});

/**
 * PUT /api/quizzes/:id
 * Update an existing quiz (must be owner or admin).
 */
router.put('/:id', async (req, res, next) => {
  try {
    const quiz = await Quiz.findById(req.params.id);
    if (!quiz) {
      return res.status(404).json({ message: 'Quiz not found' });
    }
    if (req.user.role !== 'admin' && quiz.createdBy.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Forbidden: you do not own this quiz' });
    }

    const { title, description, topic, questions } = req.body;
    const nextTitle = title !== undefined ? String(title).trim() : quiz.title;
    const nextTopic = topic !== undefined ? String(topic).trim() : quiz.topic;

    if (!nextTitle || !nextTopic) {
      return res.status(400).json({ message: 'Quiz title and topic cannot be empty' });
    }

    if (questions !== undefined) {
      const { error, questions: normalizedQuestions } = normalizeQuestions(questions, nextTopic);
      if (error) {
        return res.status(400).json({ message: error });
      }
      quiz.questions = normalizedQuestions;
    }

    quiz.title = nextTitle;
    quiz.topic = nextTopic;
    if (description !== undefined) {
      quiz.description = String(description).trim();
    }

    await quiz.save();
    return res.json({ quiz });
  } catch (err) {
    return next(err);
  }
});

/**
 * DELETE /api/quizzes/:id
 * Delete a quiz (must be owner or admin).
 */
router.delete('/:id', async (req, res, next) => {
  try {
    const quiz = await Quiz.findById(req.params.id);
    if (!quiz) {
      return res.status(404).json({ message: 'Quiz not found' });
    }
    if (req.user.role !== 'admin' && quiz.createdBy.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Forbidden: you do not own this quiz' });
    }

    await quiz.deleteOne();
    return res.json({ message: 'Quiz deleted successfully' });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
