const { env } = require('./config/env');
const { connectDB, disconnectDB } = require('./config/db');
const { logger } = require('./utils/logger');
const { app } = require('./app');

let httpServer = null;
let isShuttingDown = false;
let isStarting = false;

async function startServer() {
  if (httpServer || isStarting) {
    logger.warn('Server initialization skipped: already running or starting');
    return httpServer;
  }

  isStarting = true;

  try {
    await connectDB(env.mongodbUri);

    httpServer = await new Promise((resolve, reject) => {
      const server = app.listen(env.port, () => {
        logger.info(`NEXUS API server listening on port ${env.port}`, {
          env: env.nodeEnv,
        });
        resolve(server);
      });
      server.on('error', reject);
    });

    return httpServer;
  } catch (err) {
    logger.error('Failed to start server', { message: err.message });
    await disconnectDB().catch(() => {});
    process.exit(1);
  } finally {
    isStarting = false;
  }
}

async function shutdown(signal) {
  if (isShuttingDown) return;
  isShuttingDown = true;

  logger.info(`Received ${signal}. Shutting down gracefully...`);

  try {
    if (httpServer) {
      await new Promise((resolve) => {
        httpServer.close(() => {
          logger.info('HTTP server closed');
          resolve();
        });
      });
      httpServer = null;
    }

    await disconnectDB();
    logger.info('Shutdown complete');
    process.exit(0);
  } catch (err) {
    logger.error('Error during graceful shutdown', { message: err.message });
    process.exit(1);
  }
}

if (require.main === module) {
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  startServer();
}

module.exports = { startServer, shutdown };
