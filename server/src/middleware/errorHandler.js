const { env } = require('../config/env');
const { logger } = require('../utils/logger');

function normalizeError(err) {
  // Operational AppError
  if (err.isOperational) {
    return {
      statusCode: err.statusCode,
      code: err.code,
      message: err.message,
      details: err.details || null,
    };
  }

  // Malformed JSON payload from express.json()
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return {
      statusCode: 400,
      code: 'INVALID_JSON',
      message: 'Malformed JSON in request body',
      details: null,
    };
  }

  // Payload too large
  if (err.type === 'entity.too.large') {
    return {
      statusCode: 413,
      code: 'PAYLOAD_TOO_LARGE',
      message: 'Request payload exceeds size limit',
      details: null,
    };
  }

  // Mongoose ValidationError
  if (err.name === 'ValidationError' && err.errors) {
    const details = Object.values(err.errors).map((e) => ({
      field: e.path,
      message: e.message,
    }));
    return {
      statusCode: 400,
      code: 'VALIDATION_ERROR',
      message: 'Validation failed',
      details,
    };
  }

  // MongoDB Duplicate Key Error
  if (err.code === 11000) {
    const fields = err.keyPattern ? Object.keys(err.keyPattern) : [];
    return {
      statusCode: 409,
      code: 'DUPLICATE_KEY',
      message:
        fields.length > 0
          ? `Duplicate value for field(s): ${fields.join(', ')}`
          : 'A record with that value already exists',
      details: fields.map((field) => ({
        field,
        message: `${field} must be unique`,
      })),
    };
  }

  // Mongoose CastError (invalid ObjectId or type)
  if (err.name === 'CastError') {
    return {
      statusCode: 400,
      code: 'INVALID_ID',
      message: `Invalid value for ${err.path || 'identifier'}`,
      details: null,
    };
  }

  // JWT Errors
  if (err.name === 'TokenExpiredError') {
    return {
      statusCode: 401,
      code: 'TOKEN_EXPIRED',
      message: 'Authentication token has expired',
      details: null,
    };
  }

  if (err.name === 'JsonWebTokenError' || err.name === 'NotBeforeError') {
    return {
      statusCode: 401,
      code: 'UNAUTHORIZED',
      message: 'Invalid authentication token',
      details: null,
    };
  }

  // Rate limit error fallback
  if (err.statusCode === 429 || err.status === 429) {
    return {
      statusCode: 429,
      code: 'RATE_LIMITED',
      message: 'Too many requests, please try again later',
      details: null,
    };
  }

  const isProd = env.nodeEnv === 'production' || process.env.NODE_ENV === 'production';
  return {
    statusCode: 500,
    code: 'INTERNAL_ERROR',
    message: isProd
      ? 'An unexpected internal error occurred'
      : err.message || 'An unexpected internal error occurred',
    details: null,
  };
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  const normalized = normalizeError(err);
  const isProd = env.nodeEnv === 'production' || process.env.NODE_ENV === 'production';

  if (normalized.statusCode >= 500) {
    logger.error('Unhandled server error', {
      requestId: req.id,
      method: req.method,
      path: req.originalUrl,
      name: err.name,
      message: err.message,
    });
  }

  const response = {
    success: false,
    data: null,
    message: normalized.message,
    error: {
      code: normalized.code,
      details: normalized.details,
    },
    requestId: req.id,
  };

  if (!isProd && normalized.statusCode >= 500 && err.stack) {
    response.error.stack = err.stack;
  }

  res.status(normalized.statusCode).json(response);
}

module.exports = errorHandler;
