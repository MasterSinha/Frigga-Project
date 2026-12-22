const express = require('express');
const validate = require('../middleware/validate');
const authenticate = require('../middleware/authenticate');
const { authLimiter } = require('../middleware/rateLimiter');
const {
  registerSchema,
  loginSchema,
  sessionIdParamSchema,
} = require('../validators/auth.validator');
const authController = require('../controllers/auth.controller');

const router = express.Router();

router.post('/register', authLimiter, validate(registerSchema), authController.register);
router.post('/login', authLimiter, validate(loginSchema), authController.login);
router.post('/refresh', authLimiter, authController.refresh);
router.post('/logout', authController.logout);
router.get('/me', authenticate, authController.getMe);

router.get('/sessions', authenticate, authController.getSessions);
router.delete(
  '/sessions/:sessionId',
  authenticate,
  validate(sessionIdParamSchema),
  authController.revokeSession
);
router.delete('/sessions', authenticate, authController.revokeAllSessions);

module.exports = router;
