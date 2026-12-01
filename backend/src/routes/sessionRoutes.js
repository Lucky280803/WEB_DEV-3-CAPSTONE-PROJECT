const express = require('express');
const { Quiz } = require('../models/Quiz');
const { Session } = require('../models/Session');
const { Result } = require('../models/Result');
const { authenticate } = require('../middleware/auth');
const { requireRoles } = require('../middleware/rbac');
const { generateUniquePin } = require('../utils/pinGenerator');
const {
  formatQuestionForClient,
  joinSessionByPin,
  submitStudentAnswer,
  getSessionLeaderboard,
  getWrongQuestionsByTopicReport,
} = require('../services/sessionService');

const router = express.Router();

router.use(authenticate);

/**
 * POST /api/sessions
 * Teacher or Admin starts a new live session for a quiz with a crypto-generated PIN.
 */
router.post('/', requireRoles('teacher', 'admin'), async (req, res, next) => {
  try {
    const { quizId } = req.body;
    if (!quizId) {
      return res.status(400).json({ message: 'quizId is required' });
    }

    const quiz = await Quiz.findById(quizId);
    if (!quiz) {
      return res.status(404).json({ message: 'Quiz not found' });
    }
    if (req.user.role !== 'admin' && quiz.createdBy.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Forbidden: you can only host your own quizzes' });
    }

    const pin = await generateUniquePin();
    const session = await Session.create({
      quiz: quiz._id,
      host: req.user._id,
      pin,
      status: 'waiting',
      currentQuestionIndex: -1,
    });

    const populated = await Session.findById(session._id).populate('quiz', 'title topic description questions');
    return res.status(201).json({ session: populated });
  } catch (err) {
    return next(err);
  }
});

/**
 * GET /api/sessions
 * Teacher/Admin lists hosted sessions; Student lists sessions they participated in.
 */
router.get('/', async (req, res, next) => {
  try {
    let filter;
    if (req.user.role === 'admin') {
      filter = {};
    } else if (req.user.role === 'teacher') {
      filter = { host: req.user._id };
    } else {
      filter = { 'participants.user': req.user._id };
    }

    const sessions = await Session.find(filter)
      .populate('quiz', 'title topic questions')
      .populate('host', 'name email')
      .sort({ createdAt: -1 });

    return res.json({ sessions });
  } catch (err) {
    return next(err);
  }
});

/**
 * POST /api/sessions/join
 * Student (or any authenticated user) joins a live session using its 6-digit PIN.
 */
router.post('/join', async (req, res, next) => {
  try {
    const { pin } = req.body;
    const session = await joinSessionByPin(pin, req.user);

    const io = req.app.get('io');
    if (io) {
      io.to(`session:${session.pin}`).emit('session:participants_updated', {
        participants: session.participants,
        participantCount: session.participants.length,
      });
    }

    const existingResult = await Result.findOne({
      session: session._id,
      student: req.user._id,
    });

    return res.json({
      session: {
        _id: session._id,
        pin: session.pin,
        status: session.status,
        currentQuestionIndex: session.currentQuestionIndex,
        quizTitle: session.quiz.title,
        quizTopic: session.quiz.topic,
        totalQuestions: session.quiz.questions.length,
        participants: session.participants,
      },
      currentQuestion:
        session.status === 'active'
          ? formatQuestionForClient(session.quiz, session.currentQuestionIndex)
          : null,
      score: existingResult?.score || 0,
    });
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ message: err.message });
    }
    return next(err);
  }
});

/**
 * GET /api/sessions/:id
 * Get session state (host/admin get full quiz; participants get student-safe question).
 */
router.get('/:id', async (req, res, next) => {
  try {
    const session = await Session.findById(req.params.id)
      .populate('quiz')
      .populate('host', 'name email');

    if (!session) {
      return res.status(404).json({ message: 'Session not found' });
    }

    const isHostOrAdmin =
      req.user.role === 'admin' || session.host._id.toString() === req.user._id.toString();

    if (isHostOrAdmin) {
      const leaderboard = await getSessionLeaderboard(session._id);
      return res.json({ session, leaderboard });
    }

    const isParticipant = session.participants.some(
      (p) => p.user.toString() === req.user._id.toString()
    );
    if (!isParticipant) {
      return res.status(403).json({ message: 'Join the session with a PIN first' });
    }

    const result = await Result.findOne({ session: session._id, student: req.user._id });
    return res.json({
      session: {
        _id: session._id,
        pin: session.pin,
        status: session.status,
        currentQuestionIndex: session.currentQuestionIndex,
        quizTitle: session.quiz.title,
        quizTopic: session.quiz.topic,
        totalQuestions: session.quiz.questions.length,
        participants: session.participants,
      },
      currentQuestion:
        session.status === 'active'
          ? formatQuestionForClient(session.quiz, session.currentQuestionIndex)
          : null,
      myResult: result,
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * POST /api/sessions/:id/answer
 * HTTP fallback to submit an answer for the active question.
 */
router.post('/:id/answer', async (req, res, next) => {
  try {
    const { questionId, selectedOptionIndex } = req.body;
    const outcome = await submitStudentAnswer({
      sessionId: req.params.id,
      studentId: req.user._id,
      questionId,
      selectedOptionIndex,
    });

    const io = req.app.get('io');
    if (io) {
      io.to(`session:${outcome.session.pin}`).emit('session:answer_progress', {
        questionId: outcome.currentQuestion._id.toString(),
        answeredCount: outcome.answeredCount,
        totalParticipants: outcome.totalParticipants,
      });
    }

    return res.json({
      isCorrect: outcome.isCorrect,
      pointsEarned: outcome.pointsEarned,
      totalScore: outcome.totalScore,
    });
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ message: err.message });
    }
    return next(err);
  }
});

/**
 * GET /api/sessions/:id/report
 * Post-quiz report: leaderboard (+10 per correct) AND the Unique Twist
 * aggregation report of most missed questions grouped by topic.
 */
router.get('/:id/report', async (req, res, next) => {
  try {
    const session = await Session.findById(req.params.id)
      .populate('quiz', 'title topic description questions')
      .populate('host', 'name email');

    if (!session) {
      return res.status(404).json({ message: 'Session not found' });
    }

    const isHostOrAdmin =
      req.user.role === 'admin' || session.host._id.toString() === req.user._id.toString();
    const isParticipant = session.participants.some(
      (p) => p.user.toString() === req.user._id.toString()
    );

    if (!isHostOrAdmin && !isParticipant) {
      return res.status(403).json({ message: 'Forbidden: you cannot view this session report' });
    }

    const [leaderboard, wrongQuestionsByTopic, myResult] = await Promise.all([
      getSessionLeaderboard(session._id),
      getWrongQuestionsByTopicReport(session._id),
      Result.findOne({ session: session._id, student: req.user._id }),
    ]);

    return res.json({
      session: {
        _id: session._id,
        pin: session.pin,
        status: session.status,
        quizTitle: session.quiz.title,
        quizTopic: session.quiz.topic,
        totalQuestions: session.quiz.questions.length,
        participantCount: session.participants.length,
        hostName: session.host?.name,
        startedAt: session.startedAt,
        endedAt: session.endedAt,
      },
      leaderboard,
      wrongQuestionsByTopic,
      myResult,
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
