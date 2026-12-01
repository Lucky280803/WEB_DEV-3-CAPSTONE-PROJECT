const express = require('express');
const { User, ROLES } = require('../models/User');
const { Quiz } = require('../models/Quiz');
const { Session } = require('../models/Session');
const { Result } = require('../models/Result');
const { authenticate } = require('../middleware/auth');
const { requireRoles } = require('../middleware/rbac');

const router = express.Router();

router.use(authenticate, requireRoles('admin'));

/**
 * GET /api/admin/overview
 * Admin dashboard metrics, recent quizzes, and recent sessions.
 */
router.get('/overview', async (req, res, next) => {
  try {
    const [totalUsers, totalQuizzes, totalSessions, totalResults, roleCounts, recentSessions] =
      await Promise.all([
        User.countDocuments(),
        Quiz.countDocuments(),
        Session.countDocuments(),
        Result.countDocuments(),
        User.aggregate([
          { $group: { _id: '$role', count: { $sum: 1 } } },
        ]),
        Session.find()
          .populate('quiz', 'title topic')
          .populate('host', 'name email')
          .sort({ createdAt: -1 })
          .limit(10),
      ]);

    const roles = { student: 0, teacher: 0, admin: 0 };
    for (const entry of roleCounts) {
      roles[entry._id] = entry.count;
    }

    return res.json({
      stats: {
        totalUsers,
        totalQuizzes,
        totalSessions,
        totalResults,
        roles,
      },
      recentSessions,
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * GET /api/admin/users
 * List all registered users.
 */
router.get('/users', async (req, res, next) => {
  try {
    const users = await User.find().sort({ createdAt: -1 });
    return res.json({ users });
  } catch (err) {
    return next(err);
  }
});

/**
 * PATCH /api/admin/users/:id/role
 * Update a user's role.
 */
router.patch('/users/:id/role', async (req, res, next) => {
  try {
    const { role } = req.body;
    if (!ROLES.includes(role)) {
      return res.status(400).json({ message: `Role must be one of: ${ROLES.join(', ')}` });
    }

    const user = await User.findByIdAndUpdate(
      req.params.id,
      { role },
      { new: true, runValidators: true }
    );
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }
    return res.json({ user });
  } catch (err) {
    return next(err);
  }
});

/**
 * DELETE /api/admin/users/:id
 * Remove a user account (cannot delete self).
 */
router.delete('/users/:id', async (req, res, next) => {
  try {
    if (req.params.id === req.user._id.toString()) {
      return res.status(400).json({ message: 'Cannot delete your own admin account' });
    }
    const user = await User.findByIdAndDelete(req.params.id);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }
    return res.json({ message: 'User deleted successfully' });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
