const crypto = require('crypto');
const { Session } = require('../models/Session');

/**
 * Generate a unique 6-digit numeric session PIN using Node's crypto.randomInt.
 * Ensures no collision with existing sessions.
 * @returns {Promise<string>}
 */
async function generateUniquePin() {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const pin = String(crypto.randomInt(100000, 1000000));
    const existing = await Session.exists({ pin });
    if (!existing) {
      return pin;
    }
  }
  throw new Error('Failed to generate a unique session PIN');
}

module.exports = { generateUniquePin };
