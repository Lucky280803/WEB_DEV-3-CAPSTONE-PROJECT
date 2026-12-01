const mongoose = require('mongoose');

/**
 * Connect to MongoDB using the provided URI or MONGO_URI environment variable.
 * @param {string} [uri]
 */
async function connectDB(uri = process.env.MONGO_URI) {
  if (!uri) {
    throw new Error('MONGO_URI is not defined in environment variables');
  }

  mongoose.set('strictQuery', true);
  await mongoose.connect(uri);
  return mongoose.connection;
}

module.exports = { connectDB };
