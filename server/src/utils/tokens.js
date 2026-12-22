const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { env } = require('../config/env');

const JWT_ISSUER = 'nexus-api';
const JWT_AUDIENCE = 'nexus-client';
const JWT_ALGORITHM = 'HS256';
const REFRESH_COOKIE_NAME = 'nexus_refresh_token';

/**
 * Parse duration strings like '15m', '7d', '1h' into milliseconds.
 */
function parseDurationMs(durationStr, fallbackMs = 7 * 24 * 60 * 60 * 1000) {
  if (typeof durationStr === 'number') return durationStr;
  const match = /^(\d+)([smhd])$/.exec(String(durationStr || '').trim());
  if (!match) return fallbackMs;
  const value = Number(match[1]);
  const unit = match[2];
  const multipliers = {
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
  };
  return value * multipliers[unit];
}

function signAccessToken(userId) {
  return jwt.sign(
    {
      sub: String(userId),
      type: 'access',
    },
    env.jwtAccessSecret,
    {
      algorithm: JWT_ALGORITHM,
      expiresIn: env.accessTokenExpiresIn,
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    }
  );
}

function verifyAccessToken(token) {
  const payload = jwt.verify(token, env.jwtAccessSecret, {
    algorithms: [JWT_ALGORITHM],
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
  });

  if (!payload || payload.type !== 'access' || !payload.sub) {
    const err = new Error('Invalid token claims');
    err.name = 'JsonWebTokenError';
    throw err;
  }

  return payload;
}

function generateOpaqueRefreshToken() {
  return crypto.randomBytes(64).toString('hex');
}

function hashToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken)).digest('hex');
}

function getRefreshCookieOptions() {
  return {
    httpOnly: true,
    secure: env.cookieSecure,
    sameSite: 'lax',
    path: '/api/v1/auth',
    maxAge: parseDurationMs(env.refreshTokenExpiresIn),
  };
}

function setRefreshCookie(res, rawToken) {
  res.cookie(REFRESH_COOKIE_NAME, rawToken, getRefreshCookieOptions());
}

function clearRefreshCookie(res) {
  res.clearCookie(REFRESH_COOKIE_NAME, {
    httpOnly: true,
    secure: env.cookieSecure,
    sameSite: 'lax',
    path: '/api/v1/auth',
  });
}

module.exports = {
  REFRESH_COOKIE_NAME,
  parseDurationMs,
  signAccessToken,
  verifyAccessToken,
  generateOpaqueRefreshToken,
  hashToken,
  setRefreshCookie,
  clearRefreshCookie,
};
