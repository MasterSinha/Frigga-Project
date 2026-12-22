const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const morgan = require('morgan');
const cookieParser = require('cookie-parser');
const mongoose = require('mongoose');

const { env } = require('./config/env');
const AppError = require('./utils/AppError');
const { sendSuccess } = require('./utils/apiResponse');
const requestIdMiddleware = require('./middleware/requestId');
const { apiLimiter } = require('./middleware/rateLimiter');
const notFound = require('./middleware/notFound');
const errorHandler = require('./middleware/errorHandler');
const authRoutes = require('./routes/auth.routes');
const userRoutes = require('./routes/user.routes');
const workspaceRoutes = require('./routes/workspace.routes');
const notificationRoutes = require('./routes/notification.routes');

function createApp({ extraRoutes } = {}) {
  const app = express();

  // Deliberate proxy trust: 1 hop behind reverse proxy in production, disabled locally
  app.set('trust proxy', env.nodeEnv === 'production' ? 1 : false);

  // Correlation ID
  app.use(requestIdMiddleware);

  // Security headers
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  // Strict CORS allowlist
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || origin === env.clientUrl) {
          return callback(null, true);
        }
        return callback(
          new AppError('Origin not allowed by CORS policy', 403, 'CORS_ERROR')
        );
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id'],
    })
  );

  // Request logging without headers, cookies, or body payloads
  if (env.nodeEnv !== 'test') {
    morgan.token('req-id', (req) => req.id || '-');
    app.use(
      morgan(':req-id :method :url :status :res[content-length] - :response-time ms')
    );
  }

  // Body & cookie parsing with tight size limits
  app.use(express.json({ limit: '100kb' }));
  app.use(express.urlencoded({ extended: false, limit: '100kb' }));
  app.use(cookieParser());

  // Global API rate limiter
  app.use('/api', apiLimiter);

  // Health check endpoint
  app.get('/api/v1/health', (req, res) => {
    const dbStates = ['disconnected', 'connected', 'connecting', 'disconnecting'];
    const dbState = dbStates[mongoose.connection.readyState] || 'unknown';

    return sendSuccess(res, {
      statusCode: 200,
      message: 'Service is healthy',
      data: {
        status: 'ok',
        uptime: Math.round(process.uptime()),
        timestamp: new Date().toISOString(),
        database: dbState,
      },
    });
  });

  // API Routes
  app.use('/api/v1/auth', authRoutes);
  app.use('/api/v1/users', userRoutes);
  app.use('/api/v1/workspaces', workspaceRoutes);
  app.use('/api/v1/notifications', notificationRoutes);

  // Optional hook for testing middleware in isolation
  if (typeof extraRoutes === 'function') {
    extraRoutes(app);
  }

  // 404 & centralized error handling
  app.use(notFound);
  app.use(errorHandler);

  return app;
}

const app = createApp();

module.exports = { app, createApp };
