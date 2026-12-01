const crypto = require('crypto');
const jwt = require('jsonwebtoken');

function getAccessSecret() {
  return process.env.JWT_ACCESS_SECRET || 'dev_access_secret';
}

function getRefreshSecret() {
  return process.env.JWT_REFRESH_SECRET || 'dev_refresh_secret';
}

/**
 * Sign a short-lived JWT access token for a user.
 */
function signAccessToken(user) {
  return jwt.sign(
    {
      sub: user._id.toString(),
      email: user.email,
      name: user.name,
      role: user.role,
    },
    getAccessSecret(),
    { expiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '15m' }
  );
}

/**
 * Sign a long-lived JWT refresh token for a user.
 */
function signRefreshToken(user) {
  return jwt.sign(
    {
      sub: user._id.toString(),
      type: 'refresh',
      jti: crypto.randomUUID(),
    },
    getRefreshSecret(),
    { expiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d' }
  );
}

/**
 * Verify and decode an access token.
 */
function verifyAccessToken(token) {
  return jwt.verify(token, getAccessSecret());
}

/**
 * Verify and decode a refresh token.
 */
function verifyRefreshToken(token) {
  return jwt.verify(token, getRefreshSecret());
}

module.exports = {
  signAccessToken,
  signRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
};
