const crypto = require('crypto');
const User = require('../models/User');
const RefreshToken = require('../models/RefreshToken');
const AppError = require('../utils/AppError');
const { env } = require('../config/env');
const { logger } = require('../utils/logger');
const {
  signAccessToken,
  generateOpaqueRefreshToken,
  hashToken,
  parseDurationMs,
} = require('../utils/tokens');

async function issueSessionTokens(userId, metadata = {}) {
  const accessToken = signAccessToken(userId);
  const rawRefreshToken = generateOpaqueRefreshToken();
  const tokenHash = hashToken(rawRefreshToken);
  const familyId = crypto.randomUUID();
  const expiresAt = new Date(
    Date.now() + parseDurationMs(env.refreshTokenExpiresIn)
  );

  await RefreshToken.create({
    userId,
    tokenHash,
    familyId,
    userAgent: String(metadata.userAgent || '').slice(0, 512),
    ipAddress: String(metadata.ipAddress || '').slice(0, 64),
    expiresAt,
  });

  return { accessToken, rawRefreshToken };
}

async function revokeTokenFamily(familyId) {
  await RefreshToken.updateMany(
    { familyId, isRevoked: false },
    { $set: { isRevoked: true, revokedAt: new Date() } }
  );
}

async function registerUser({ name, email, password }, metadata = {}) {
  const existing = await User.findOne({ email }).lean();
  if (existing) {
    throw new AppError(
      'An account with this email already exists',
      409,
      'EMAIL_ALREADY_EXISTS'
    );
  }

  const passwordHash = await User.hashPassword(password);
  const user = await User.create({
    name,
    email,
    passwordHash,
    lastLoginAt: new Date(),
  });

  const { accessToken, rawRefreshToken } = await issueSessionTokens(
    user._id,
    metadata
  );

  return {
    user: user.toJSON(),
    accessToken,
    rawRefreshToken,
  };
}

async function loginUser({ email, password }, metadata = {}) {
  const user = await User.findOne({ email }).select('+passwordHash');
  if (!user) {
    throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }

  const isPasswordValid = await user.comparePassword(password);
  if (!isPasswordValid) {
    throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }

  if (!user.isActive) {
    throw new AppError(
      'Your account has been deactivated',
      403,
      'ACCOUNT_INACTIVE'
    );
  }

  user.lastLoginAt = new Date();
  await user.save();

  const { accessToken, rawRefreshToken } = await issueSessionTokens(
    user._id,
    metadata
  );

  return {
    user: user.toJSON(),
    accessToken,
    rawRefreshToken,
  };
}

/**
 * Atomically rotate a refresh token with strict single-use and family reuse detection.
 */
async function rotateRefreshToken(rawRefreshToken, metadata = {}) {
  if (!rawRefreshToken) {
    throw new AppError(
      'Refresh token is missing',
      401,
      'REFRESH_TOKEN_MISSING'
    );
  }

  const incomingHash = hashToken(rawRefreshToken);
  const now = new Date();
  const nextRawToken = generateOpaqueRefreshToken();
  const nextTokenHash = hashToken(nextRawToken);

  // Atomic conditional update: only one concurrent request can consume this token
  const consumed = await RefreshToken.findOneAndUpdate(
    {
      tokenHash: incomingHash,
      isRevoked: false,
      expiresAt: { $gt: now },
    },
    {
      $set: {
        isRevoked: true,
        revokedAt: now,
        replacedByTokenHash: nextTokenHash,
      },
    },
    { returnDocument: 'before' }
  );

  if (!consumed) {
    const existing = await RefreshToken.findOne({ tokenHash: incomingHash }).lean();

    if (!existing) {
      throw new AppError(
        'Invalid refresh token',
        401,
        'INVALID_REFRESH_TOKEN'
      );
    }

    if (existing.isRevoked) {
      await revokeTokenFamily(existing.familyId);
      logger.warn('Refresh token reuse detected; revoked token family', {
        userId: String(existing.userId),
        familyId: existing.familyId,
        ipAddress: metadata.ipAddress || '',
      });
      throw new AppError(
        'Refresh token reuse detected. Please sign in again.',
        401,
        'REFRESH_TOKEN_REUSED'
      );
    }

    throw new AppError(
      'Refresh token has expired',
      401,
      'REFRESH_TOKEN_EXPIRED'
    );
  }

  const user = await User.findById(consumed.userId);
  if (!user) {
    await revokeTokenFamily(consumed.familyId);
    throw new AppError('User account no longer exists', 401, 'UNAUTHORIZED');
  }

  if (!user.isActive) {
    await revokeTokenFamily(consumed.familyId);
    throw new AppError(
      'Your account has been deactivated',
      403,
      'ACCOUNT_INACTIVE'
    );
  }

  const nextExpiresAt = new Date(
    Date.now() + parseDurationMs(env.refreshTokenExpiresIn)
  );

  await RefreshToken.create({
    userId: user._id,
    tokenHash: nextTokenHash,
    familyId: consumed.familyId,
    userAgent: String(metadata.userAgent || consumed.userAgent || '').slice(0, 512),
    ipAddress: String(metadata.ipAddress || consumed.ipAddress || '').slice(0, 64),
    expiresAt: nextExpiresAt,
  });

  const accessToken = signAccessToken(user._id);

  return {
    user: user.toJSON(),
    accessToken,
    rawRefreshToken: nextRawToken,
  };
}

async function logoutSession(rawRefreshToken) {
  if (!rawRefreshToken) return;

  const tokenHash = hashToken(rawRefreshToken);
  const stored = await RefreshToken.findOne({ tokenHash }).lean();
  if (!stored) return;

  await revokeTokenFamily(stored.familyId);
}

async function listActiveSessions(userId, currentRawRefreshToken = null) {
  const currentHash = currentRawRefreshToken
    ? hashToken(currentRawRefreshToken)
    : null;

  const sessions = await RefreshToken.find({
    userId,
    isRevoked: false,
    expiresAt: { $gt: new Date() },
  })
    .select('_id familyId userAgent ipAddress createdAt expiresAt tokenHash')
    .sort({ createdAt: -1 })
    .lean();

  return sessions.map((session) => ({
    id: session._id,
    familyId: session.familyId,
    userAgent: session.userAgent,
    ipAddress: session.ipAddress,
    createdAt: session.createdAt,
    expiresAt: session.expiresAt,
    isCurrent: currentHash ? session.tokenHash === currentHash : false,
  }));
}

async function revokeSessionById(userId, sessionId, currentRawRefreshToken = null) {
  const session = await RefreshToken.findOne({
    _id: sessionId,
    userId,
  }).lean();

  if (!session) {
    throw new AppError('Session not found', 404, 'SESSION_NOT_FOUND');
  }

  await revokeTokenFamily(session.familyId);

  const currentHash = currentRawRefreshToken
    ? hashToken(currentRawRefreshToken)
    : null;
  const revokedCurrent = currentHash ? session.tokenHash === currentHash : false;

  return { revokedCurrent };
}

async function revokeAllSessions(userId) {
  const result = await RefreshToken.updateMany(
    { userId, isRevoked: false },
    { $set: { isRevoked: true, revokedAt: new Date() } }
  );

  return { revokedCount: result.modifiedCount || 0 };
}

module.exports = {
  registerUser,
  loginUser,
  rotateRefreshToken,
  logoutSession,
  listActiveSessions,
  revokeSessionById,
  revokeAllSessions,
  issueSessionTokens,
};
