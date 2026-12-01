require('dotenv').config();
const http = require('http');
const { Server } = require('socket.io');
const { connectDB } = require('./config/db');
const { createApp } = require('./app');
const { registerQuizSocket } = require('./socket/quizSocket');

const PORT = Number(process.env.PORT) || 5000;

async function startServer() {
  await connectDB();
  console.log('Connected to MongoDB');

  const app = createApp();
  const server = http.createServer(app);

  const io = new Server(server, {
    cors: {
      origin: process.env.CLIENT_ORIGIN ? process.env.CLIENT_ORIGIN.split(',') : '*',
      credentials: true,
    },
  });

  app.set('io', io);
  registerQuizSocket(io);

  server.listen(PORT, () => {
    console.log(`QuizBlitz server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start QuizBlitz server:', err);
  process.exit(1);
});
