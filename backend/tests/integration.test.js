const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { Server } = require('socket.io');
const { io: ioClient } = require('socket.io-client');

process.env.JWT_ACCESS_SECRET = 'test_access_secret';
process.env.JWT_REFRESH_SECRET = 'test_refresh_secret';

const { createApp } = require('../src/app');
const { registerQuizSocket } = require('../src/socket/quizSocket');
const { User } = require('../src/models/User');

let mongod;
let server;
let baseUrl;

async function api(path, { method = 'GET', token, body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  return { status: res.status, data };
}

function connectSocket(token) {
  return new Promise((resolve, reject) => {
    const socket = ioClient(baseUrl, {
      auth: { token },
      transports: ['websocket'],
    });
    socket.on('connect', () => resolve(socket));
    socket.on('connect_error', (err) => reject(err));
  });
}

function emitAck(socket, event, payload) {
  return new Promise((resolve) => {
    socket.emit(event, payload, (response) => resolve(response));
  });
}

test.before(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());

  const app = createApp();
  server = http.createServer(app);
  const io = new Server(server, { cors: { origin: '*' } });
  app.set('io', io);
  registerQuizSocket(io);

  await new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      baseUrl = `http://127.0.0.1:${port}`;
      resolve();
    });
  });
});

test.after(async () => {
  await mongoose.disconnect();
  await new Promise((resolve) => server.close(resolve));
  await mongod.stop();
});

test('QuizBlitz end-to-end: auth (JWT + refresh + bcrypt), RBAC, Quiz CRUD, crypto PIN live session, +10 scoring, and topic-grouped wrong-question aggregation', async () => {
  // 1. Register Teacher, 2 Students, and Admin
  const teacherReg = await api('/api/auth/register', {
    method: 'POST',
    body: { name: 'Teacher One', email: 'teacher1@test.dev', password: 'password123', role: 'teacher' },
  });
  assert.equal(teacherReg.status, 201);
  assert.ok(teacherReg.data.accessToken);
  assert.ok(teacherReg.data.refreshToken);

  // Verify password was hashed with bcrypt (not plaintext)
  const storedTeacher = await User.findOne({ email: 'teacher1@test.dev' }).select('+passwordHash');
  assert.notEqual(storedTeacher.passwordHash, 'password123');
  assert.ok(storedTeacher.passwordHash.startsWith('$2'));

  const student1Reg = await api('/api/auth/register', {
    method: 'POST',
    body: { name: 'Student Alpha', email: 'alpha@test.dev', password: 'password123', role: 'student' },
  });
  assert.equal(student1Reg.status, 201);

  const student2Reg = await api('/api/auth/register', {
    method: 'POST',
    body: { name: 'Student Beta', email: 'beta@test.dev', password: 'password123', role: 'student' },
  });
  assert.equal(student2Reg.status, 201);

  const adminReg = await api('/api/auth/register', {
    method: 'POST',
    body: { name: 'Admin Root', email: 'admin@test.dev', password: 'password123', role: 'admin' },
  });
  assert.equal(adminReg.status, 201);

  // 2. Test Login & Refresh Token Rotation
  const loginRes = await api('/api/auth/login', {
    method: 'POST',
    body: { email: 'teacher1@test.dev', password: 'password123' },
  });
  assert.equal(loginRes.status, 200);
  const refreshRes = await api('/api/auth/refresh', {
    method: 'POST',
    body: { refreshToken: loginRes.data.refreshToken },
  });
  assert.equal(refreshRes.status, 200);
  assert.ok(refreshRes.data.accessToken);
  assert.notEqual(refreshRes.data.refreshToken, loginRes.data.refreshToken);

  const teacherToken = refreshRes.data.accessToken;
  const student1Token = student1Reg.data.accessToken;
  const student2Token = student2Reg.data.accessToken;
  const adminToken = adminReg.data.accessToken;

  // 3. RBAC checks: Student cannot access teacher quiz CRUD or admin routes
  const forbiddenQuizCreate = await api('/api/quizzes', {
    method: 'POST',
    token: student1Token,
    body: {
      title: 'Unauthorized',
      topic: 'Security',
      questions: [{ text: 'Q?', topic: 'Security', options: ['A', 'B'], correctOptionIndex: 0 }],
    },
  });
  assert.equal(forbiddenQuizCreate.status, 403);

  const forbiddenAdmin = await api('/api/admin/overview', { token: teacherToken });
  assert.equal(forbiddenAdmin.status, 403);

  const allowedAdmin = await api('/api/admin/overview', { token: adminToken });
  assert.equal(allowedAdmin.status, 200);
  assert.equal(allowedAdmin.data.stats.totalUsers, 4);

  // 4. Quiz CRUD by Teacher
  const createQuizRes = await api('/api/quizzes', {
    method: 'POST',
    token: teacherToken,
    body: {
      title: 'JS & DB Mastery',
      description: 'Live classroom test',
      topic: 'Full Stack',
      questions: [
        {
          text: 'What is 2 + 2?',
          topic: 'Math',
          options: ['3', '4', '5', '6'],
          correctOptionIndex: 1,
        },
        {
          text: 'Which stage groups documents in MongoDB?',
          topic: 'MongoDB',
          options: ['$split', '$group', '$join', '$slice'],
          correctOptionIndex: 1,
        },
        {
          text: 'Which stage flattens arrays in MongoDB?',
          topic: 'MongoDB',
          options: ['$unwind', '$flat', '$map', '$push'],
          correctOptionIndex: 0,
        },
      ],
    },
  });
  assert.equal(createQuizRes.status, 201);
  const quizId = createQuizRes.data.quiz._id;

  const updateQuizRes = await api(`/api/quizzes/${quizId}`, {
    method: 'PUT',
    token: teacherToken,
    body: { title: 'JS & DB Mastery Updated' },
  });
  assert.equal(updateQuizRes.status, 200);
  assert.equal(updateQuizRes.data.quiz.title, 'JS & DB Mastery Updated');

  // 5. Teacher starts a live session (6-digit crypto PIN)
  const startSessionRes = await api('/api/sessions', {
    method: 'POST',
    token: teacherToken,
    body: { quizId },
  });
  assert.equal(startSessionRes.status, 201);
  const { session } = startSessionRes.data;
  assert.match(session.pin, /^\d{6}$/);

  // 6. Connect Teacher and Students via Socket.IO
  const teacherSocket = await connectSocket(teacherToken);
  const student1Socket = await connectSocket(student1Token);
  const student2Socket = await connectSocket(student2Token);

  try {
    const hostJoin = await emitAck(teacherSocket, 'host:join_room', { sessionId: session._id });
    assert.equal(hostJoin.ok, true);

    const s1Join = await emitAck(student1Socket, 'student:join_room', { pin: session.pin });
    const s2Join = await emitAck(student2Socket, 'student:join_room', { pin: session.pin });
    assert.equal(s1Join.ok, true);
    assert.equal(s2Join.ok, true);

    // Wait for Q1 broadcast when teacher starts quiz
    const q1Promise1 = new Promise((res) => student1Socket.once('quiz:question', res));
    const q1Promise2 = new Promise((res) => student2Socket.once('quiz:question', res));
    const startAck = await emitAck(teacherSocket, 'host:start_quiz', { sessionId: session._id });
    assert.equal(startAck.ok, true);

    const [q1Data1, q1Data2] = await Promise.all([q1Promise1, q1Promise2]);
    assert.equal(q1Data1.question.index, 0);
    assert.equal(q1Data1.question.correctOptionIndex, undefined); // never leaked to students!
    assert.equal(q1Data2.question.text, 'What is 2 + 2?');

    // Q1 (Math): Student 1 gets it RIGHT (+10), Student 2 gets it RIGHT (+10)
    const a1q1 = await emitAck(student1Socket, 'student:submit_answer', {
      sessionId: session._id,
      questionId: q1Data1.question.questionId,
      selectedOptionIndex: 1,
    });
    const a2q1 = await emitAck(student2Socket, 'student:submit_answer', {
      sessionId: session._id,
      questionId: q1Data2.question.questionId,
      selectedOptionIndex: 1,
    });
    assert.equal(a1q1.pointsEarned, 10);
    assert.equal(a2q1.pointsEarned, 10);

    // Teacher advances to Q2 (MongoDB: $group)
    const q2Promise1 = new Promise((res) => student1Socket.once('quiz:question', res));
    const q2Promise2 = new Promise((res) => student2Socket.once('quiz:question', res));
    await emitAck(teacherSocket, 'host:next_question', { sessionId: session._id });
    const [q2Data1, q2Data2] = await Promise.all([q2Promise1, q2Promise2]);

    // Q2: BOTH students get it WRONG (2 wrong!)
    const a1q2 = await emitAck(student1Socket, 'student:submit_answer', {
      sessionId: session._id,
      questionId: q2Data1.question.questionId,
      selectedOptionIndex: 0,
    });
    const a2q2 = await emitAck(student2Socket, 'student:submit_answer', {
      sessionId: session._id,
      questionId: q2Data2.question.questionId,
      selectedOptionIndex: 2,
    });
    assert.equal(a1q2.isCorrect, false);
    assert.equal(a2q2.isCorrect, false);

    // Teacher advances to Q3 (MongoDB: $unwind)
    const q3Promise1 = new Promise((res) => student1Socket.once('quiz:question', res));
    const q3Promise2 = new Promise((res) => student2Socket.once('quiz:question', res));
    await emitAck(teacherSocket, 'host:next_question', { sessionId: session._id });
    const [q3Data1, q3Data2] = await Promise.all([q3Promise1, q3Promise2]);

    // Q3: Student 1 gets it RIGHT (+10 => total 20), Student 2 gets it WRONG (total 10)
    const a1q3 = await emitAck(student1Socket, 'student:submit_answer', {
      sessionId: session._id,
      questionId: q3Data1.question.questionId,
      selectedOptionIndex: 0,
    });
    const a2q3 = await emitAck(student2Socket, 'student:submit_answer', {
      sessionId: session._id,
      questionId: q3Data2.question.questionId,
      selectedOptionIndex: 3,
    });
    assert.equal(a1q3.totalScore, 20);
    assert.equal(a2q3.totalScore, 10);

    // Teacher calls next_question after last question -> ends quiz
    const endPromise = new Promise((res) => student1Socket.once('quiz:ended', res));
    const endAck = await emitAck(teacherSocket, 'host:next_question', { sessionId: session._id });
    assert.equal(endAck.ok, true);
    assert.equal(endAck.finished, true);
    const endedEvent = await endPromise;
    assert.equal(endedEvent.leaderboard[0].name, 'Student Alpha');
    assert.equal(endedEvent.leaderboard[0].score, 20);
    assert.equal(endedEvent.leaderboard[1].score, 10);

    // 7. Verify Aggregation Report via REST endpoint
    const reportRes = await api(`/api/sessions/${session._id}/report`, {
      token: teacherToken,
    });
    assert.equal(reportRes.status, 200);
    const topics = reportRes.data.wrongQuestionsByTopic;
    assert.equal(topics.length, 2);

    // MongoDB topic had 3 wrong answers total, sorted first!
    assert.equal(topics[0].topic, 'MongoDB');
    assert.equal(topics[0].topicWrongTotal, 3);
    // Most missed question inside MongoDB is "$group" (2 wrong) before "$unwind" (1 wrong)
    assert.equal(topics[0].questions[0].questionText, 'Which stage groups documents in MongoDB?');
    assert.equal(topics[0].questions[0].wrongCount, 2);
    assert.equal(topics[0].questions[1].wrongCount, 1);

    // Math topic had 0 wrong answers
    assert.equal(topics[1].topic, 'Math');
    assert.equal(topics[1].topicWrongTotal, 0);
  } finally {
    teacherSocket.disconnect();
    student1Socket.disconnect();
    student2Socket.disconnect();
  }
});
