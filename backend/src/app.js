const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');
const authRoutes = require('./routes/authRoutes');
const quizRoutes = require('./routes/quizRoutes');
const sessionRoutes = require('./routes/sessionRoutes');
const adminRoutes = require('./routes/adminRoutes');

function createApp() {
  const app = express();

  app.use(
    cors({
      origin: process.env.CLIENT_ORIGIN ? process.env.CLIENT_ORIGIN.split(',') : '*',
      credentials: true,
    })
  );
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', service: 'QuizBlitz API' });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/quizzes', quizRoutes);
  app.use('/api/sessions', sessionRoutes);
  app.use('/api/admin', adminRoutes);

  // Serve built React frontend in production when frontend/dist exists
  const frontendDistPath = path.resolve(__dirname, '../../frontend/dist');
  const frontendIndexPath = path.join(frontendDistPath, 'index.html');
  if (fs.existsSync(frontendIndexPath)) {
    app.use(express.static(frontendDistPath));
    app.use((req, res, next) => {
      if (
        req.method === 'GET' &&
        !req.path.startsWith('/api') &&
        !req.path.startsWith('/socket.io')
      ) {
        return res.sendFile(frontendIndexPath);
      }
      return next();
    });
  }

  // Centralized error handler
  app.use((err, req, res, next) => {
    if (res.headersSent) {
      return next(err);
    }
    const status = err.status || (err.name === 'CastError' ? 400 : 500);
    const message =
      err.name === 'ValidationError'
        ? Object.values(err.errors)
            .map((e) => e.message)
            .join(', ')
        : err.message || 'Internal server error';
    return res.status(status).json({ message });
  });

  return app;
}

module.exports = { createApp };
