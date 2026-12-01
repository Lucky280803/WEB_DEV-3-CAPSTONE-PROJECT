const DB_KEY = 'quizblitz_standalone_db_v1';
const CHANNEL_NAME = 'quizblitz_live_channel';

function uid(prefix = 'id') {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function generateCryptoPin(existingPins) {
  const arr = new Uint32Array(1);
  for (let i = 0; i < 15; i += 1) {
    crypto.getRandomValues(arr);
    const pin = String(100000 + (arr[0] % 900000));
    if (!existingPins.has(pin)) return pin;
  }
  return String(100000 + Math.floor(Math.random() * 900000));
}

function initialDb() {
  const teacherId = 'usr_teacher_demo';
  const student1Id = 'usr_student1_demo';
  const student2Id = 'usr_student2_demo';
  const adminId = 'usr_admin_demo';
  const quizId = 'quiz_demo_1';

  return {
    users: [
      {
        _id: teacherId,
        name: 'Prof. Ada Lovelace',
        email: 'teacher@quizblitz.dev',
        password: 'Password123!',
        role: 'teacher',
        createdAt: new Date().toISOString(),
      },
      {
        _id: student1Id,
        name: 'Alex Student',
        email: 'student1@quizblitz.dev',
        password: 'Password123!',
        role: 'student',
        createdAt: new Date().toISOString(),
      },
      {
        _id: student2Id,
        name: 'Maya Student',
        email: 'student2@quizblitz.dev',
        password: 'Password123!',
        role: 'student',
        createdAt: new Date().toISOString(),
      },
      {
        _id: adminId,
        name: 'Admin User',
        email: 'admin@quizblitz.dev',
        password: 'Password123!',
        role: 'admin',
        createdAt: new Date().toISOString(),
      },
    ],
    quizzes: [
      {
        _id: quizId,
        title: 'Full-Stack Web Fundamentals',
        description: 'Test your knowledge of HTTP, MongoDB, React, and Node.js.',
        topic: 'Web Development',
        createdBy: teacherId,
        createdAt: new Date().toISOString(),
        questions: [
          {
            _id: 'q_demo_1',
            text: 'Which HTTP status code indicates a resource was successfully created?',
            topic: 'HTTP & REST',
            options: ['200 OK', '201 Created', '204 No Content', '400 Bad Request'],
            correctOptionIndex: 1,
          },
          {
            _id: 'q_demo_2',
            text: 'Which MongoDB aggregation stage flattens an array field into separate documents?',
            topic: 'MongoDB',
            options: ['$group', '$project', '$unwind', '$lookup'],
            correctOptionIndex: 2,
          },
          {
            _id: 'q_demo_3',
            text: 'In React, which hook lets you subscribe to a Context value?',
            topic: 'React',
            options: ['useState', 'useContext', 'useRef', 'useMemo'],
            correctOptionIndex: 1,
          },
          {
            _id: 'q_demo_4',
            text: 'Which Node.js core module provides cryptographically strong random values for PINs?',
            topic: 'Node.js Security',
            options: ['fs', 'path', 'crypto', 'events'],
            correctOptionIndex: 2,
          },
        ],
      },
    ],
    sessions: [],
    results: [],
  };
}

function loadDb() {
  try {
    const raw = localStorage.getItem(DB_KEY);
    if (!raw) {
      const seed = initialDb();
      localStorage.setItem(DB_KEY, JSON.stringify(seed));
      return seed;
    }
    return JSON.parse(raw);
  } catch {
    const seed = initialDb();
    localStorage.setItem(DB_KEY, JSON.stringify(seed));
    return seed;
  }
}

function saveDb(db) {
  localStorage.setItem(DB_KEY, JSON.stringify(db));
}

function makeError(message, status = 400) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function sanitizeUser(u) {
  return {
    id: u._id,
    _id: u._id,
    name: u.name,
    email: u.email,
    role: u.role,
    createdAt: u.createdAt,
  };
}

function makeToken(userId, type = 'access') {
  return `standalone.${type}.${userId}.${Date.now()}`;
}

function parseToken(token) {
  if (!token || !token.startsWith('standalone.')) return null;
  const parts = token.split('.');
  return parts[2] || null;
}

function getAuthUser(db, token) {
  const userId = parseToken(token);
  if (!userId) throw makeError('Authorization token required', 401);
  const user = db.users.find((u) => u._id === userId);
  if (!user) throw makeError('Invalid or expired session', 401);
  return user;
}

function formatQuestionForClient(quiz, index) {
  if (!quiz || index < 0 || index >= quiz.questions.length) return null;
  const q = quiz.questions[index];
  return {
    questionId: q._id,
    index,
    totalQuestions: quiz.questions.length,
    text: q.text,
    topic: q.topic,
    options: q.options,
  };
}

function getLeaderboard(db, sessionId) {
  return db.results
    .filter((r) => r.session === sessionId)
    .map((r) => {
      const student = db.users.find((u) => u._id === r.student);
      return {
        studentId: r.student,
        name: student?.name || 'Student',
        email: student?.email || '',
        score: r.score,
        correctAnswers: r.answers.filter((a) => a.isCorrect).length,
        totalAnswered: r.answers.length,
      };
    })
    .sort((a, b) => b.score - a.score)
    .map((row, idx) => ({ rank: idx + 1, ...row }));
}

function getWrongQuestionsByTopic(db, sessionId) {
  const qMap = new Map();
  for (const res of db.results.filter((r) => r.session === sessionId)) {
    for (const ans of res.answers) {
      const key = `${ans.topic}::${ans.questionId}`;
      if (!qMap.has(key)) {
        qMap.set(key, {
          topic: ans.topic,
          questionId: ans.questionId,
          questionText: ans.questionText,
          wrongCount: 0,
          correctCount: 0,
          totalAttempts: 0,
        });
      }
      const entry = qMap.get(key);
      entry.totalAttempts += 1;
      if (ans.isCorrect) entry.correctCount += 1;
      else entry.wrongCount += 1;
    }
  }

  const topicMap = new Map();
  for (const q of qMap.values()) {
    q.wrongRate = q.totalAttempts ? Math.round((q.wrongCount / q.totalAttempts) * 1000) / 10 : 0;
    if (!topicMap.has(q.topic)) {
      topicMap.set(q.topic, {
        topic: q.topic,
        topicWrongTotal: 0,
        topicCorrectTotal: 0,
        topicAttempts: 0,
        questions: [],
      });
    }
    const tg = topicMap.get(q.topic);
    tg.topicWrongTotal += q.wrongCount;
    tg.topicCorrectTotal += q.correctCount;
    tg.topicAttempts += q.totalAttempts;
    tg.questions.push(q);
  }

  const groups = Array.from(topicMap.values()).map((tg) => {
    tg.questions.sort((a, b) => b.wrongCount - a.wrongCount || b.wrongRate - a.wrongRate);
    tg.topicWrongRate = tg.topicAttempts
      ? Math.round((tg.topicWrongTotal / tg.topicAttempts) * 1000) / 10
      : 0;
    return tg;
  });

  groups.sort((a, b) => b.topicWrongTotal - a.topicWrongTotal || b.topicWrongRate - a.topicWrongRate);
  return groups;
}

function populateSession(db, s) {
  const quiz = db.quizzes.find((q) => q._id === s.quiz) || null;
  const host = db.users.find((u) => u._id === s.host);
  return {
    ...s,
    quiz,
    host: host ? sanitizeUser(host) : null,
  };
}

export async function handleStandaloneApi(path, options = {}, token) {
  const method = (options.method || 'GET').toUpperCase();
  const body =
    options.body && typeof options.body === 'string'
      ? JSON.parse(options.body)
      : options.body || {};
  const cleanPath = path.split('?')[0];
  const db = loadDb();

  // Auth routes
  if (cleanPath === '/api/auth/register' && method === 'POST') {
    const { name, email, password, role = 'student' } = body;
    if (!name || !email || !password) throw makeError('Name, email, and password are required', 400);
    if (String(password).length < 6) throw makeError('Password must be at least 6 characters', 400);
    const normEmail = String(email).toLowerCase().trim();
    if (db.users.some((u) => u.email === normEmail)) {
      throw makeError('An account with this email already exists', 409);
    }
    const user = {
      _id: uid('usr'),
      name: String(name).trim(),
      email: normEmail,
      password: String(password),
      role,
      createdAt: new Date().toISOString(),
    };
    db.users.push(user);
    saveDb(db);
    return {
      user: sanitizeUser(user),
      accessToken: makeToken(user._id, 'access'),
      refreshToken: makeToken(user._id, 'refresh'),
    };
  }

  if (cleanPath === '/api/auth/login' && method === 'POST') {
    const { email, password } = body;
    const normEmail = String(email || '').toLowerCase().trim();
    const user = db.users.find((u) => u.email === normEmail && u.password === String(password));
    if (!user) throw makeError('Invalid email or password', 401);
    return {
      user: sanitizeUser(user),
      accessToken: makeToken(user._id, 'access'),
      refreshToken: makeToken(user._id, 'refresh'),
    };
  }

  if (cleanPath === '/api/auth/refresh' && method === 'POST') {
    const userId = parseToken(body.refreshToken);
    const user = db.users.find((u) => u._id === userId);
    if (!user) throw makeError('Invalid refresh token', 401);
    return {
      user: sanitizeUser(user),
      accessToken: makeToken(user._id, 'access'),
      refreshToken: makeToken(user._id, 'refresh'),
    };
  }

  if (cleanPath === '/api/auth/logout' && method === 'POST') {
    return { message: 'Logged out successfully' };
  }

  const currentUser = getAuthUser(db, token);

  if (cleanPath === '/api/auth/me' && method === 'GET') {
    return { user: sanitizeUser(currentUser) };
  }

  // Quiz CRUD (teacher/admin RBAC)
  if (cleanPath === '/api/quizzes' && method === 'GET') {
    if (!['teacher', 'admin'].includes(currentUser.role)) {
      throw makeError('Forbidden: requires role (teacher or admin)', 403);
    }
    const quizzes = db.quizzes
      .filter((q) => currentUser.role === 'admin' || q.createdBy === currentUser._id)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    return { quizzes };
  }

  if (cleanPath === '/api/quizzes' && method === 'POST') {
    if (!['teacher', 'admin'].includes(currentUser.role)) {
      throw makeError('Forbidden: requires role (teacher or admin)', 403);
    }
    const { title, description = '', topic, questions = [] } = body;
    if (!title || !topic || !questions.length) {
      throw makeError('Title, topic, and at least one question are required', 400);
    }
    const quiz = {
      _id: uid('quiz'),
      title: String(title).trim(),
      description: String(description).trim(),
      topic: String(topic).trim(),
      createdBy: currentUser._id,
      createdAt: new Date().toISOString(),
      questions: questions.map((q) => ({
        _id: uid('q'),
        text: String(q.text).trim(),
        topic: String(q.topic || topic).trim(),
        options: q.options.map((o) => String(o).trim()).filter(Boolean),
        correctOptionIndex: Number(q.correctOptionIndex),
      })),
    };
    db.quizzes.push(quiz);
    saveDb(db);
    return { quiz };
  }

  const quizMatch = cleanPath.match(/^\/api\/quizzes\/([^/]+)$/);
  if (quizMatch) {
    if (!['teacher', 'admin'].includes(currentUser.role)) {
      throw makeError('Forbidden: requires role (teacher or admin)', 403);
    }
    const quizIdx = db.quizzes.findIndex((q) => q._id === quizMatch[1]);
    if (quizIdx === -1) throw makeError('Quiz not found', 404);
    const quiz = db.quizzes[quizIdx];
    if (currentUser.role !== 'admin' && quiz.createdBy !== currentUser._id) {
      throw makeError('Forbidden: you do not own this quiz', 403);
    }

    if (method === 'GET') return { quiz };
    if (method === 'PUT') {
      if (body.title) quiz.title = String(body.title).trim();
      if (body.topic) quiz.topic = String(body.topic).trim();
      if (body.description !== undefined) quiz.description = String(body.description).trim();
      if (Array.isArray(body.questions)) {
        quiz.questions = body.questions.map((q) => ({
          _id: q._id || uid('q'),
          text: String(q.text).trim(),
          topic: String(q.topic || quiz.topic).trim(),
          options: q.options.map((o) => String(o).trim()).filter(Boolean),
          correctOptionIndex: Number(q.correctOptionIndex),
        }));
      }
      saveDb(db);
      return { quiz };
    }
    if (method === 'DELETE') {
      db.quizzes.splice(quizIdx, 1);
      saveDb(db);
      return { message: 'Quiz deleted successfully' };
    }
  }

  // Sessions
  if (cleanPath === '/api/sessions' && method === 'POST') {
    if (!['teacher', 'admin'].includes(currentUser.role)) {
      throw makeError('Forbidden: requires role (teacher or admin)', 403);
    }
    const quiz = db.quizzes.find((q) => q._id === body.quizId);
    if (!quiz) throw makeError('Quiz not found', 404);
    const pin = generateCryptoPin(new Set(db.sessions.map((s) => s.pin)));
    const session = {
      _id: uid('sess'),
      quiz: quiz._id,
      host: currentUser._id,
      pin,
      status: 'waiting',
      currentQuestionIndex: -1,
      questionRevealed: false,
      participants: [],
      startedAt: null,
      endedAt: null,
      createdAt: new Date().toISOString(),
    };
    db.sessions.push(session);
    saveDb(db);
    return { session: populateSession(db, session) };
  }

  if (cleanPath === '/api/sessions' && method === 'GET') {
    const sessions = db.sessions
      .filter((s) => {
        if (currentUser.role === 'admin') return true;
        if (currentUser.role === 'teacher') return s.host === currentUser._id;
        return s.participants.some((p) => p.user === currentUser._id);
      })
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .map((s) => populateSession(db, s));
    return { sessions };
  }

  const sessionReportMatch = cleanPath.match(/^\/api\/sessions\/([^/]+)\/report$/);
  if (sessionReportMatch && method === 'GET') {
    const s = db.sessions.find((item) => item._id === sessionReportMatch[1]);
    if (!s) throw makeError('Session not found', 404);
    const quiz = db.quizzes.find((q) => q._id === s.quiz);
    const host = db.users.find((u) => u._id === s.host);
    const myResult = db.results.find((r) => r.session === s._id && r.student === currentUser._id) || null;
    return {
      session: {
        _id: s._id,
        pin: s.pin,
        status: s.status,
        quizTitle: quiz?.title || 'Quiz',
        quizTopic: quiz?.topic || '',
        totalQuestions: quiz?.questions?.length || 0,
        participantCount: s.participants.length,
        hostName: host?.name || 'Teacher',
        startedAt: s.startedAt,
        endedAt: s.endedAt,
      },
      leaderboard: getLeaderboard(db, s._id),
      wrongQuestionsByTopic: getWrongQuestionsByTopic(db, s._id),
      myResult,
    };
  }

  const sessionMatch = cleanPath.match(/^\/api\/sessions\/([^/]+)$/);
  if (sessionMatch && method === 'GET') {
    const s = db.sessions.find((item) => item._id === sessionMatch[1]);
    if (!s) throw makeError('Session not found', 404);
    return {
      session: populateSession(db, s),
      leaderboard: getLeaderboard(db, s._id),
    };
  }

  // Admin
  if (cleanPath === '/api/admin/overview' && method === 'GET') {
    if (currentUser.role !== 'admin') throw makeError('Forbidden: requires role (admin)', 403);
    const roles = { student: 0, teacher: 0, admin: 0 };
    for (const u of db.users) roles[u.role] = (roles[u.role] || 0) + 1;
    return {
      stats: {
        totalUsers: db.users.length,
        totalQuizzes: db.quizzes.length,
        totalSessions: db.sessions.length,
        totalResults: db.results.length,
        roles,
      },
      recentSessions: db.sessions
        .slice(-10)
        .reverse()
        .map((s) => populateSession(db, s)),
    };
  }

  if (cleanPath === '/api/admin/users' && method === 'GET') {
    if (currentUser.role !== 'admin') throw makeError('Forbidden: requires role (admin)', 403);
    return { users: db.users.map(sanitizeUser) };
  }

  const adminRoleMatch = cleanPath.match(/^\/api\/admin\/users\/([^/]+)\/role$/);
  if (adminRoleMatch && method === 'PATCH') {
    if (currentUser.role !== 'admin') throw makeError('Forbidden: requires role (admin)', 403);
    const u = db.users.find((item) => item._id === adminRoleMatch[1]);
    if (!u) throw makeError('User not found', 404);
    u.role = body.role;
    saveDb(db);
    return { user: sanitizeUser(u) };
  }

  const adminDeleteMatch = cleanPath.match(/^\/api\/admin\/users\/([^/]+)$/);
  if (adminDeleteMatch && method === 'DELETE') {
    if (currentUser.role !== 'admin') throw makeError('Forbidden: requires role (admin)', 403);
    db.users = db.users.filter((item) => item._id !== adminDeleteMatch[1]);
    saveDb(db);
    return { message: 'User deleted successfully' };
  }

  throw makeError(`Route not found: ${method} ${cleanPath}`, 404);
}

/**
 * BroadcastChannel-backed Socket.IO compatible emitter for live multi-tab play
 * when deployed as a standalone static frontend on Netlify.
 */
export function createStandaloneSocket(token) {
  const listeners = new Map();
  const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(CHANNEL_NAME) : null;
  let activePin = null;

  function triggerLocal(event, data) {
    const set = listeners.get(event);
    if (!set) return;
    for (const fn of set) fn(data);
  }

  function broadcastRoom(pin, event, data) {
    triggerLocal(event, data);
    if (channel) {
      channel.postMessage({ pin, event, data });
    }
  }

  if (channel) {
    channel.onmessage = (msg) => {
      const { pin, event, data } = msg.data || {};
      if (pin && pin === activePin) {
        triggerLocal(event, data);
      }
    };
  }

  const socket = {
    on(event, fn) {
      if (!listeners.has(event)) listeners.set(event, new Set());
      listeners.get(event).add(fn);
      if (event === 'connect') {
        setTimeout(() => fn(), 0);
      }
    },
    off(event, fn) {
      const set = listeners.get(event);
      if (!set) return;
      if (fn) set.delete(fn);
      else set.clear();
    },
    emit(event, payload, cb) {
      const db = loadDb();
      let currentUser;
      try {
        currentUser = getAuthUser(db, token);
      } catch (err) {
        cb?.({ ok: false, message: err.message });
        return;
      }

      if (event === 'host:join_room') {
        const session = db.sessions.find((s) => s._id === payload.sessionId);
        if (!session) return cb?.({ ok: false, message: 'Session not found' });
        activePin = session.pin;
        const quiz = db.quizzes.find((q) => q._id === session.quiz);
        const currentQ = quiz?.questions?.[session.currentQuestionIndex];
        const answeredCount = currentQ
          ? db.results.filter(
              (r) => r.session === session._id && r.answers.some((a) => a.questionId === currentQ._id)
            ).length
          : 0;
        return cb?.({
          ok: true,
          status: session.status,
          pin: session.pin,
          participants: session.participants,
          currentQuestionIndex: session.currentQuestionIndex,
          questionRevealed: session.questionRevealed,
          answeredCount,
          leaderboard: getLeaderboard(db, session._id),
        });
      }

      if (event === 'student:join_room') {
        const cleanPin = String(payload.pin || '').trim();
        const session = db.sessions.find((s) => s.pin === cleanPin);
        if (!session) return cb?.({ ok: false, message: 'No live session found with that PIN' });
        if (session.status === 'completed') {
          return cb?.({ ok: false, message: 'This quiz session has already ended' });
        }
        activePin = session.pin;
        const quiz = db.quizzes.find((q) => q._id === session.quiz);
        if (!session.participants.some((p) => p.user === currentUser._id)) {
          session.participants.push({
            user: currentUser._id,
            name: currentUser.name,
            joinedAt: new Date().toISOString(),
          });
        }
        let result = db.results.find((r) => r.session === session._id && r.student === currentUser._id);
        if (!result) {
          result = {
            _id: uid('res'),
            session: session._id,
            quiz: session.quiz,
            student: currentUser._id,
            answers: [],
            score: 0,
          };
          db.results.push(result);
        }
        saveDb(db);

        broadcastRoom(session.pin, 'session:participants_updated', {
          participants: session.participants,
          participantCount: session.participants.length,
        });

        const currentQuestion =
          session.status === 'active'
            ? formatQuestionForClient(quiz, session.currentQuestionIndex)
            : null;
        const existingAnswer = currentQuestion
          ? result.answers.find((a) => a.questionId === currentQuestion.questionId)
          : null;

        return cb?.({
          ok: true,
          sessionId: session._id,
          pin: session.pin,
          quizTitle: quiz?.title || 'Quiz',
          quizTopic: quiz?.topic || '',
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
          score: result.score,
          participantCount: session.participants.length,
        });
      }

      if (event === 'host:start_quiz') {
        const session = db.sessions.find((s) => s._id === payload.sessionId);
        if (!session) return cb?.({ ok: false, message: 'Session not found' });
        const quiz = db.quizzes.find((q) => q._id === session.quiz);
        session.status = 'active';
        session.currentQuestionIndex = 0;
        session.questionRevealed = false;
        session.startedAt = session.startedAt || new Date().toISOString();
        saveDb(db);

        const questionPayload = formatQuestionForClient(quiz, 0);
        broadcastRoom(session.pin, 'quiz:question', {
          question: questionPayload,
          totalParticipants: session.participants.length,
        });
        return cb?.({ ok: true, question: questionPayload });
      }

      if (event === 'host:reveal_question') {
        const session = db.sessions.find((s) => s._id === payload.sessionId);
        if (!session) return cb?.({ ok: false, message: 'Session not found' });
        const quiz = db.quizzes.find((q) => q._id === session.quiz);
        const currentQ = quiz?.questions?.[session.currentQuestionIndex];
        if (!currentQ) return cb?.({ ok: false, message: 'No active question' });
        session.questionRevealed = true;
        saveDb(db);

        const optionCounts = currentQ.options.map(() => 0);
        for (const r of db.results.filter((item) => item.session === session._id)) {
          const ans = r.answers.find((a) => a.questionId === currentQ._id);
          if (ans && optionCounts[ans.selectedOptionIndex] !== undefined) {
            optionCounts[ans.selectedOptionIndex] += 1;
          }
        }
        const breakdown = {
          questionId: currentQ._id,
          correctOptionIndex: currentQ.correctOptionIndex,
          optionCounts,
        };
        const leaderboard = getLeaderboard(db, session._id);
        broadcastRoom(session.pin, 'quiz:question_revealed', { breakdown, leaderboard });
        return cb?.({ ok: true, breakdown, leaderboard });
      }

      if (event === 'host:next_question') {
        const session = db.sessions.find((s) => s._id === payload.sessionId);
        if (!session) return cb?.({ ok: false, message: 'Session not found' });
        const quiz = db.quizzes.find((q) => q._id === session.quiz);
        const nextIdx = session.currentQuestionIndex + 1;
        if (nextIdx < quiz.questions.length) {
          session.currentQuestionIndex = nextIdx;
          session.questionRevealed = false;
          saveDb(db);
          const questionPayload = formatQuestionForClient(quiz, nextIdx);
          broadcastRoom(session.pin, 'quiz:question', {
            question: questionPayload,
            totalParticipants: session.participants.length,
          });
          return cb?.({ ok: true, finished: false, question: questionPayload });
        }

        session.status = 'completed';
        session.endedAt = new Date().toISOString();
        saveDb(db);
        const leaderboard = getLeaderboard(db, session._id);
        const wrongQuestionsByTopic = getWrongQuestionsByTopic(db, session._id);
        broadcastRoom(session.pin, 'quiz:ended', {
          sessionId: session._id,
          leaderboard,
          wrongQuestionsByTopic,
        });
        return cb?.({ ok: true, finished: true, leaderboard, wrongQuestionsByTopic });
      }

      if (event === 'host:end_quiz') {
        const session = db.sessions.find((s) => s._id === payload.sessionId);
        if (!session) return cb?.({ ok: false, message: 'Session not found' });
        session.status = 'completed';
        session.endedAt = new Date().toISOString();
        saveDb(db);
        const leaderboard = getLeaderboard(db, session._id);
        const wrongQuestionsByTopic = getWrongQuestionsByTopic(db, session._id);
        broadcastRoom(session.pin, 'quiz:ended', {
          sessionId: session._id,
          leaderboard,
          wrongQuestionsByTopic,
        });
        return cb?.({ ok: true, leaderboard, wrongQuestionsByTopic });
      }

      if (event === 'student:submit_answer') {
        const session = db.sessions.find((s) => s._id === payload.sessionId);
        if (!session || session.status !== 'active') {
          return cb?.({ ok: false, message: 'Session is not active' });
        }
        const quiz = db.quizzes.find((q) => q._id === session.quiz);
        const currentQ = quiz.questions[session.currentQuestionIndex];
        let result = db.results.find((r) => r.session === session._id && r.student === currentUser._id);
        if (!result) {
          result = {
            _id: uid('res'),
            session: session._id,
            quiz: session.quiz,
            student: currentUser._id,
            answers: [],
            score: 0,
          };
          db.results.push(result);
        }
        if (result.answers.some((a) => a.questionId === currentQ._id)) {
          return cb?.({ ok: false, message: 'You have already answered this question' });
        }
        const optionIdx = Number(payload.selectedOptionIndex);
        const isCorrect = optionIdx === currentQ.correctOptionIndex;
        const pointsEarned = isCorrect ? 10 : 0;
        result.answers.push({
          questionId: currentQ._id,
          questionText: currentQ.text,
          topic: currentQ.topic,
          selectedOptionIndex: optionIdx,
          correctOptionIndex: currentQ.correctOptionIndex,
          isCorrect,
          answeredAt: new Date().toISOString(),
        });
        result.score += pointsEarned;
        saveDb(db);

        const answeredCount = db.results.filter(
          (r) => r.session === session._id && r.answers.some((a) => a.questionId === currentQ._id)
        ).length;
        broadcastRoom(session.pin, 'session:answer_progress', {
          questionId: currentQ._id,
          answeredCount,
          totalParticipants: session.participants.length,
        });

        return cb?.({
          ok: true,
          isCorrect,
          pointsEarned,
          totalScore: result.score,
        });
      }

      return cb?.({ ok: false, message: `Unknown event: ${event}` });
    },
    disconnect() {
      if (channel) channel.close();
      listeners.clear();
    },
  };

  return socket;
}
