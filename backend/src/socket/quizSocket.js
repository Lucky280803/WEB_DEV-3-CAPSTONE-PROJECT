const { verifyAccessToken } = require('../utils/tokens');
const { User } = require('../models/User');
const { Session } = require('../models/Session');
const { Result } = require('../models/Result');
const {
  formatQuestionForClient,
  joinSessionByPin,
  submitStudentAnswer,
  getQuestionBreakdown,
  getSessionLeaderboard,
  getWrongQuestionsByTopicReport,
} = require('../services/sessionService');

function roomName(pin) {
  return `session:${pin}`;
}

async function authorizeHostSession(sessionId, user) {
  const session = await Session.findById(sessionId).populate('quiz');
  if (!session) {
    throw new Error('Session not found');
  }
  const isOwner = session.host.toString() === user._id.toString();
  if (user.role !== 'admin' && !isOwner) {
    throw new Error('Forbidden: only the session host or admin can control this quiz');
  }
  return session;
}

/**
 * Attach Socket.IO authentication and live classroom quiz event handlers.
 * @param {import('socket.io').Server} io
 */
function registerQuizSocket(io) {
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) {
        return next(new Error('Authentication token required'));
      }
      const payload = verifyAccessToken(token);
      const user = await User.findById(payload.sub);
      if (!user) {
        return next(new Error('User not found'));
      }
      socket.user = user;
      return next();
    } catch {
      return next(new Error('Invalid or expired socket token'));
    }
  });

  io.on('connection', (socket) => {
    /**
     * Teacher/Admin joins the control room for a session they host.
     */
    socket.on('host:join_room', async ({ sessionId }, cb) => {
      try {
        const session = await authorizeHostSession(sessionId, socket.user);
        socket.join(roomName(session.pin));

        const leaderboard = await getSessionLeaderboard(session._id);
        let answeredCount = 0;
        if (session.status === 'active' && session.currentQuestionIndex >= 0) {
          const currentQ = session.quiz.questions[session.currentQuestionIndex];
          if (currentQ) {
            answeredCount = await Result.countDocuments({
              session: session._id,
              'answers.questionId': currentQ._id,
            });
          }
        }

        cb?.({
          ok: true,
          status: session.status,
          pin: session.pin,
          participants: session.participants,
          currentQuestionIndex: session.currentQuestionIndex,
          questionRevealed: session.questionRevealed,
          answeredCount,
          leaderboard,
        });
      } catch (err) {
        cb?.({ ok: false, message: err.message });
      }
    });

    /**
     * Student joins a live session room using the crypto-generated PIN.
     */
    socket.on('student:join_room', async ({ pin }, cb) => {
      try {
        const session = await joinSessionByPin(pin, socket.user);
        socket.join(roomName(session.pin));

        io.to(roomName(session.pin)).emit('session:participants_updated', {
          participants: session.participants,
          participantCount: session.participants.length,
        });

        const result = await Result.findOne({
          session: session._id,
          student: socket.user._id,
        });

        const currentQuestion =
          session.status === 'active'
            ? formatQuestionForClient(session.quiz, session.currentQuestionIndex)
            : null;

        const existingAnswer = currentQuestion
          ? result?.answers.find((a) => a.questionId.toString() === currentQuestion.questionId)
          : null;

        cb?.({
          ok: true,
          sessionId: session._id.toString(),
          pin: session.pin,
          quizTitle: session.quiz.title,
          quizTopic: session.quiz.topic,
          status: session.status,
          currentQuestion,
          alreadyAnswered: Boolean(existingAnswer),
          lastAnswerResult: existingAnswer
            ? {
                isCorrect: existingAnswer.isCorrect,
                selectedOptionIndex: existingAnswer.selectedOptionIndex,
                pointsEarned: existingAnswer.isCorrect ? 10 : 0,
              }
            : null,
          score: result?.score || 0,
          participantCount: session.participants.length,
        });
      } catch (err) {
        cb?.({ ok: false, message: err.message });
      }
    });

    /**
     * Teacher starts the quiz and broadcasts Question 1 to all joined students.
     */
    socket.on('host:start_quiz', async ({ sessionId }, cb) => {
      try {
        const session = await authorizeHostSession(sessionId, socket.user);
        if (session.status === 'completed') {
          throw new Error('This session has already completed');
        }

        session.status = 'active';
        session.currentQuestionIndex = 0;
        session.questionRevealed = false;
        session.startedAt = session.startedAt || new Date();
        await session.save();

        const questionPayload = formatQuestionForClient(session.quiz, 0);
        io.to(roomName(session.pin)).emit('quiz:question', {
          question: questionPayload,
          totalParticipants: session.participants.length,
        });

        cb?.({ ok: true, question: questionPayload });
      } catch (err) {
        cb?.({ ok: false, message: err.message });
      }
    });

    /**
     * Teacher reveals answer distribution and correct option for the active question.
     */
    socket.on('host:reveal_question', async ({ sessionId }, cb) => {
      try {
        const session = await authorizeHostSession(sessionId, socket.user);
        if (session.status !== 'active') {
          throw new Error('Session is not active');
        }
        const currentQ = session.quiz.questions[session.currentQuestionIndex];
        if (!currentQ) {
          throw new Error('No active question to reveal');
        }

        session.questionRevealed = true;
        await session.save();

        const breakdown = await getQuestionBreakdown(session._id, currentQ);
        const leaderboard = await getSessionLeaderboard(session._id);

        io.to(roomName(session.pin)).emit('quiz:question_revealed', {
          breakdown,
          leaderboard,
        });

        cb?.({ ok: true, breakdown, leaderboard });
      } catch (err) {
        cb?.({ ok: false, message: err.message });
      }
    });

    /**
     * Teacher advances to the next question or completes the quiz if on the last one.
     */
    socket.on('host:next_question', async ({ sessionId }, cb) => {
      try {
        const session = await authorizeHostSession(sessionId, socket.user);
        if (session.status !== 'active') {
          throw new Error('Session is not active');
        }

        const nextIndex = session.currentQuestionIndex + 1;
        if (nextIndex < session.quiz.questions.length) {
          session.currentQuestionIndex = nextIndex;
          session.questionRevealed = false;
          await session.save();

          const questionPayload = formatQuestionForClient(session.quiz, nextIndex);
          io.to(roomName(session.pin)).emit('quiz:question', {
            question: questionPayload,
            totalParticipants: session.participants.length,
          });

          return cb?.({ ok: true, finished: false, question: questionPayload });
        }

        session.status = 'completed';
        session.endedAt = new Date();
        await session.save();

        const [leaderboard, wrongQuestionsByTopic] = await Promise.all([
          getSessionLeaderboard(session._id),
          getWrongQuestionsByTopicReport(session._id),
        ]);

        io.to(roomName(session.pin)).emit('quiz:ended', {
          sessionId: session._id.toString(),
          leaderboard,
          wrongQuestionsByTopic,
        });

        return cb?.({ ok: true, finished: true, leaderboard, wrongQuestionsByTopic });
      } catch (err) {
        return cb?.({ ok: false, message: err.message });
      }
    });

    /**
     * Teacher manually finishes the quiz early and broadcasts final results.
     */
    socket.on('host:end_quiz', async ({ sessionId }, cb) => {
      try {
        const session = await authorizeHostSession(sessionId, socket.user);
        session.status = 'completed';
        session.endedAt = session.endedAt || new Date();
        await session.save();

        const [leaderboard, wrongQuestionsByTopic] = await Promise.all([
          getSessionLeaderboard(session._id),
          getWrongQuestionsByTopicReport(session._id),
        ]);

        io.to(roomName(session.pin)).emit('quiz:ended', {
          sessionId: session._id.toString(),
          leaderboard,
          wrongQuestionsByTopic,
        });

        cb?.({ ok: true, leaderboard, wrongQuestionsByTopic });
      } catch (err) {
        cb?.({ ok: false, message: err.message });
      }
    });

    /**
     * Student submits an answer for the active question (+10 points if correct).
     */
    socket.on('student:submit_answer', async ({ sessionId, questionId, selectedOptionIndex }, cb) => {
      try {
        const outcome = await submitStudentAnswer({
          sessionId,
          studentId: socket.user._id,
          questionId,
          selectedOptionIndex,
        });

        io.to(roomName(outcome.session.pin)).emit('session:answer_progress', {
          questionId: outcome.currentQuestion._id.toString(),
          answeredCount: outcome.answeredCount,
          totalParticipants: outcome.totalParticipants,
        });

        cb?.({
          ok: true,
          isCorrect: outcome.isCorrect,
          pointsEarned: outcome.pointsEarned,
          totalScore: outcome.totalScore,
        });
      } catch (err) {
        cb?.({ ok: false, message: err.message });
      }
    });
  });
}

module.exports = { registerQuizSocket };
