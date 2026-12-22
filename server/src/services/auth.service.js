const crypto = require('crypto');
const User = require('../models/User');
const RefreshToken = require('../models/RefreshToken');
const AppError = require('../utils/AppError');
const { env } = require('../config/env');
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

async function logoutSession(rawRefreshToken) {
  if (!rawRefreshToken) return;

  const tokenHash = hashToken(rawRefreshToken);
  const stored = await RefreshToken.findOne({ tokenHash });
  if (!stored) return;

  await RefreshToken.updateMany(
    { familyId: stored.familyId, isRevoked: false },
    { $set: { isRevoked: true, revokedAt: new Date() } }
  );
}

module.exports = {
  registerUser,
  loginUser,
  logoutSession,
  issueSessionTokens,
};
