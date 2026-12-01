const mongoose = require('mongoose');
const { Session } = require('../models/Session');
const { Quiz } = require('../models/Quiz');
const { Result } = require('../models/Result');

const POINTS_PER_CORRECT = 10;

/**
 * Build a student-safe question payload (never exposes correctOptionIndex).
 */
function formatQuestionForClient(quiz, index) {
  if (!quiz || index < 0 || index >= quiz.questions.length) {
    return null;
  }
  const q = quiz.questions[index];
  return {
    questionId: q._id.toString(),
    index,
    totalQuestions: quiz.questions.length,
    text: q.text,
    topic: q.topic,
    options: q.options,
  };
}

/**
 * Join a session by PIN for the given user.
 * Creates/ensures participant entry and Result record.
 */
async function joinSessionByPin(pin, user) {
  const cleanPin = String(pin || '').trim();
  if (!cleanPin) {
    const err = new Error('Session PIN is required');
    err.status = 400;
    throw err;
  }

  const session = await Session.findOne({ pin: cleanPin }).populate('quiz');
  if (!session) {
    const err = new Error('No live session found with that PIN');
    err.status = 404;
    throw err;
  }
  if (session.status === 'completed') {
    const err = new Error('This quiz session has already ended');
    err.status = 400;
    throw err;
  }

  const alreadyJoined = session.participants.some(
    (p) => p.user.toString() === user._id.toString()
  );
  if (!alreadyJoined) {
    session.participants.push({
      user: user._id,
      name: user.name,
      joinedAt: new Date(),
    });
    await session.save();
  }

  await Result.findOneAndUpdate(
    { session: session._id, student: user._id },
    {
      $setOnInsert: {
        session: session._id,
        quiz: session.quiz._id,
        student: user._id,
        answers: [],
        score: 0,
      },
    },
    { upsert: true, new: true }
  );

  return session;
}

/**
 * Record a student's answer for a question in a live session.
 * Enforces one answer per question per student and adds +10 points when correct.
 */
async function submitStudentAnswer({ sessionId, studentId, questionId, selectedOptionIndex }) {
  const session = await Session.findById(sessionId).populate('quiz');
  if (!session) {
    const err = new Error('Session not found');
    err.status = 404;
    throw err;
  }
  if (session.status !== 'active') {
    const err = new Error('Session is not currently accepting answers');
    err.status = 400;
    throw err;
  }

  const currentQuestion = session.quiz.questions[session.currentQuestionIndex];
  if (!currentQuestion) {
    const err = new Error('No active question in this session');
    err.status = 400;
    throw err;
  }
  if (questionId && currentQuestion._id.toString() !== String(questionId)) {
    const err = new Error('Question is no longer active');
    err.status = 400;
    throw err;
  }

  const optionIdx = Number(selectedOptionIndex);
  if (
    !Number.isInteger(optionIdx) ||
    optionIdx < 0 ||
    optionIdx >= currentQuestion.options.length
  ) {
    const err = new Error('Invalid option selected');
    err.status = 400;
    throw err;
  }

  let result = await Result.findOne({ session: session._id, student: studentId });
  if (!result) {
    result = new Result({
      session: session._id,
      quiz: session.quiz._id,
      student: studentId,
      answers: [],
      score: 0,
    });
  }

  const alreadyAnswered = result.answers.some(
    (a) => a.questionId.toString() === currentQuestion._id.toString()
  );
  if (alreadyAnswered) {
    const err = new Error('You have already answered this question');
    err.status = 409;
    throw err;
  }

  const isCorrect = optionIdx === currentQuestion.correctOptionIndex;
  const pointsEarned = isCorrect ? POINTS_PER_CORRECT : 0;

  result.answers.push({
    questionId: currentQuestion._id,
    questionText: currentQuestion.text,
    topic: currentQuestion.topic,
    selectedOptionIndex: optionIdx,
    correctOptionIndex: currentQuestion.correctOptionIndex,
    isCorrect,
    answeredAt: new Date(),
  });
  result.score += pointsEarned;
  await result.save();

  const answeredCount = await Result.countDocuments({
    session: session._id,
    'answers.questionId': currentQuestion._id,
  });

  return {
    session,
    currentQuestion,
    isCorrect,
    pointsEarned,
    totalScore: result.score,
    answeredCount,
    totalParticipants: session.participants.length,
  };
}

/**
 * Compute per-question answer statistics for the current question (for teacher reveal).
 */
async function getQuestionBreakdown(sessionId, question) {
  const results = await Result.find({ session: sessionId });
  const optionCounts = question.options.map(() => 0);
  let correctCount = 0;
  let wrongCount = 0;

  for (const resDoc of results) {
    const ans = resDoc.answers.find(
      (a) => a.questionId.toString() === question._id.toString()
    );
    if (ans) {
      if (ans.selectedOptionIndex >= 0 && ans.selectedOptionIndex < optionCounts.length) {
        optionCounts[ans.selectedOptionIndex] += 1;
      }
      if (ans.isCorrect) correctCount += 1;
      else wrongCount += 1;
    }
  }

  return {
    questionId: question._id.toString(),
    correctOptionIndex: question.correctOptionIndex,
    optionCounts,
    correctCount,
    wrongCount,
    totalAnswered: correctCount + wrongCount,
  };
}

/**
 * Build the session leaderboard ordered by score descending.
 */
async function getSessionLeaderboard(sessionId) {
  const results = await Result.find({ session: sessionId })
    .populate('student', 'name email')
    .sort({ score: -1, updatedAt: 1 });

  return results.map((r, idx) => ({
    rank: idx + 1,
    studentId: r.student?._id?.toString() || '',
    name: r.student?.name || 'Student',
    email: r.student?.email || '',
    score: r.score,
    correctAnswers: r.answers.filter((a) => a.isCorrect).length,
    totalAnswered: r.answers.length,
  }));
}

/**
 * Unique Twist: MongoDB Aggregation pipeline returning the questions most
 * students got wrong in a session, grouped by topic.
 */
async function getWrongQuestionsByTopicReport(sessionId) {
  const objectId = new mongoose.Types.ObjectId(sessionId);

  const groupedByTopic = await Result.aggregate([
    { $match: { session: objectId } },
    { $unwind: '$answers' },
    {
      $group: {
        _id: {
          topic: '$answers.topic',
          questionId: '$answers.questionId',
          questionText: '$answers.questionText',
        },
        totalAttempts: { $sum: 1 },
        wrongCount: {
          $sum: { $cond: [{ $eq: ['$answers.isCorrect', false] }, 1, 0] },
        },
        correctCount: {
          $sum: { $cond: [{ $eq: ['$answers.isCorrect', true] }, 1, 0] },
        },
      },
    },
    {
      $addFields: {
        wrongRate: {
          $cond: [
            { $gt: ['$totalAttempts', 0] },
            {
              $round: [
                { $multiply: [{ $divide: ['$wrongCount', '$totalAttempts'] }, 100] },
                1,
              ],
            },
            0,
          ],
        },
      },
    },
    {
      $sort: {
        wrongCount: -1,
        wrongRate: -1,
        totalAttempts: -1,
      },
    },
    {
      $group: {
        _id: '$_id.topic',
        topicWrongTotal: { $sum: '$wrongCount' },
        topicCorrectTotal: { $sum: '$correctCount' },
        topicAttempts: { $sum: '$totalAttempts' },
        questions: {
          $push: {
            questionId: '$_id.questionId',
            questionText: '$_id.questionText',
            wrongCount: '$wrongCount',
            correctCount: '$correctCount',
            totalAttempts: '$totalAttempts',
            wrongRate: '$wrongRate',
          },
        },
      },
    },
    {
      $addFields: {
        topicWrongRate: {
          $cond: [
            { $gt: ['$topicAttempts', 0] },
            {
              $round: [
                { $multiply: [{ $divide: ['$topicWrongTotal', '$topicAttempts'] }, 100] },
                1,
              ],
            },
            0,
          ],
        },
      },
    },
    {
      $project: {
        _id: 0,
        topic: '$_id',
        topicWrongTotal: 1,
        topicCorrectTotal: 1,
        topicAttempts: 1,
        topicWrongRate: 1,
        questions: 1,
      },
    },
    {
      $sort: {
        topicWrongTotal: -1,
        topicWrongRate: -1,
        topic: 1,
      },
    },
  ]);

  return groupedByTopic;
}

module.exports = {
  POINTS_PER_CORRECT,
  formatQuestionForClient,
  joinSessionByPin,
  submitStudentAnswer,
  getQuestionBreakdown,
  getSessionLeaderboard,
  getWrongQuestionsByTopicReport,
};
