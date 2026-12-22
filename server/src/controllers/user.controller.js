const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/apiResponse');
const { clearRefreshCookie } = require('../utils/tokens');
const userService = require('../services/user.service');

const updateProfile = asyncHandler(async (req, res) => {
  const user = await userService.updateProfile(req.userId, req.body);

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Profile updated successfully',
    data: { user },
  });
});

const changePassword = asyncHandler(async (req, res) => {
  const result = await userService.changePassword(req.userId, req.body);
  clearRefreshCookie(res);

  return sendSuccess(res, {
    statusCode: 200,
    message: result.message,
    data: null,
  });
});

module.exports = { updateProfile, changePassword };
