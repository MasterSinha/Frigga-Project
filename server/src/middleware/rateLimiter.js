const { rateLimit } = require('express-rate-limit');
const { env } = require('../config/env');

function createRateLimiter({ windowMs, max, message }) {
  return rateLimit({
    windowMs,
    max,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skip: () => env.nodeEnv === 'test',
    handler: (req, res) => {
      res.status(429).json({
        success: false,
        data: null,
        message: message || 'Too many requests, please try again later.',
        error: {
          code: 'RATE_LIMITED',
          details: null,
        },
        requestId: req.id,
      });
    },
  });
}

const apiLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 200,
  message: 'Too many requests from this IP, please try again later.',
});

const authLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 15,
  message: 'Too many authentication attempts, please try again later.',
});

module.exports = { apiLimiter, authLimiter, createRateLimiter };
