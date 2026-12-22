const mongoose = require('mongoose');
const { logger } = require('../utils/logger');

let listenersRegistered = false;

/**
 * Mask credentials in MongoDB URI before logging.
 */
function maskMongoUri(uri) {
  return uri.replace(/\/\/([^:]+):([^@]+)@/, '//***:***@');
}

function registerConnectionListeners() {
  if (listenersRegistered) return;
  listenersRegistered = true;

  mongoose.connection.on('connected', () => {
    logger.info('MongoDB connection established');
  });

  mongoose.connection.on('error', (err) => {
    logger.error('MongoDB connection error', { message: err.message });
  });

  mongoose.connection.on('disconnected', () => {
    logger.warn('MongoDB disconnected');
  });
}

/**
 * Connect to MongoDB with strict URI validation and lifecycle listeners.
 */
async function connectDB(uri) {
  if (!uri || (!uri.startsWith('mongodb://') && !uri.startsWith('mongodb+srv://'))) {
    throw new Error('Cannot connect to MongoDB: invalid connection URI');
  }

  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  registerConnectionListeners();
  mongoose.set('strictQuery', true);

  logger.info('Connecting to MongoDB', { uri: maskMongoUri(uri) });
  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 5000,
    autoIndex: true,
  });

  return mongoose.connection;
}

/**
 * Gracefully close the MongoDB connection.
 */
async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

module.exports = { connectDB, disconnectDB, maskMongoUri };
