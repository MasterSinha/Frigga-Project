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

module.exports = { register, login, logout, getMe };
