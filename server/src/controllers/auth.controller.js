const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/apiResponse');
const {
  REFRESH_COOKIE_NAME,
  setRefreshCookie,
  clearRefreshCookie,
} = require('../utils/tokens');
const authService = require('../services/auth.service');

function getRequestMetadata(req) {
  return {
    userAgent: req.get('user-agent') || '',
    ipAddress: req.ip || '',
  };
}

const register = asyncHandler(async (req, res) => {
  const { user, accessToken, rawRefreshToken } = await authService.registerUser(
    req.body,
    getRequestMetadata(req)
  );

  setRefreshCookie(res, rawRefreshToken);

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Account registered successfully',
    data: { user, accessToken },
  });
});

const login = asyncHandler(async (req, res) => {
  const { user, accessToken, rawRefreshToken } = await authService.loginUser(
    req.body,
    getRequestMetadata(req)
  );

  setRefreshCookie(res, rawRefreshToken);

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Logged in successfully',
    data: { user, accessToken },
  });
});

const refresh = asyncHandler(async (req, res) => {
  const rawRefreshToken = req.cookies?.[REFRESH_COOKIE_NAME];

  try {
    const result = await authService.rotateRefreshToken(
      rawRefreshToken,
      getRequestMetadata(req)
    );

    setRefreshCookie(res, result.rawRefreshToken);

    return sendSuccess(res, {
      statusCode: 200,
      message: 'Session refreshed successfully',
      data: { user: result.user, accessToken: result.accessToken },
    });
  } catch (err) {
    clearRefreshCookie(res);
    throw err;
  }
});

const logout = asyncHandler(async (req, res) => {
  const rawRefreshToken = req.cookies?.[REFRESH_COOKIE_NAME];
  await authService.logoutSession(rawRefreshToken);

  clearRefreshCookie(res);

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Logged out successfully',
    data: null,
  });
});

const getMe = asyncHandler(async (req, res) => {
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Current user retrieved',
    data: { user: req.user.toJSON() },
  });
});

const getSessions = asyncHandler(async (req, res) => {
  const rawRefreshToken = req.cookies?.[REFRESH_COOKIE_NAME];
  const sessions = await authService.listActiveSessions(
    req.userId,
    rawRefreshToken
  );

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Active sessions retrieved',
    data: { sessions },
  });
});

const revokeSession = asyncHandler(async (req, res) => {
  const rawRefreshToken = req.cookies?.[REFRESH_COOKIE_NAME];
  const { revokedCurrent } = await authService.revokeSessionById(
    req.userId,
    req.params.sessionId,
    rawRefreshToken
  );

  if (revokedCurrent) {
    clearRefreshCookie(res);
  }

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Session revoked successfully',
    data: null,
  });
});

const revokeAllSessions = asyncHandler(async (req, res) => {
  const { revokedCount } = await authService.revokeAllSessions(req.userId);
  clearRefreshCookie(res);

  return sendSuccess(res, {
    statusCode: 200,
    message: 'All sessions revoked successfully',
    data: { revokedCount },
  });
});

module.exports = {
  register,
  login,
  refresh,
  logout,
  getMe,
  getSessions,
  revokeSession,
  revokeAllSessions,
};
