const mongoose = require('mongoose');

/**
 * Run a callback inside a MongoDB transaction when supported (replica set / mongos).
 * Falls back to running without a session on standalone MongoDB instances.
 */
async function withTransaction(fn) {
  const session = await mongoose.startSession();
  try {
    let result;
    try {
      await session.withTransaction(async () => {
        result = await fn(session);
      });
      return result;
    } catch (err) {
      const msg = String(err.message || '');
      const isStandaloneUnsupported =
        err.code === 20 ||
        msg.includes('Transaction numbers are only allowed on a replica set member') ||
        msg.includes('does not support retryable writes');

      if (isStandaloneUnsupported) {
        return await fn(null);
      }
      throw err;
    }
  } finally {
    await session.endSession();
  }
}

module.exports = { withTransaction };
