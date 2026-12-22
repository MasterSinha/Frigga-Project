const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/apiResponse');
const analyticsService = require('../services/analytics.service');

const getWorkspaceAnalytics = asyncHandler(async (req, res) => {
  const analytics = await analyticsService.getWorkspaceAnalytics(
    req.workspaceId
  );

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Workspace analytics retrieved successfully',
    data: { analytics },
  });
});

module.exports = { getWorkspaceAnalytics };
