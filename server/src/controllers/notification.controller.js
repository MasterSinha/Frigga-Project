const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/apiResponse');
const notificationService = require('../services/notification.service');

const listNotifications = asyncHandler(async (req, res) => {
  const { notifications, unreadCount, meta } =
    await notificationService.listNotifications(req.userId, req.validatedQuery);

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Notifications retrieved successfully',
    data: { notifications, unreadCount },
    meta,
  });
});

const markAsRead = asyncHandler(async (req, res) => {
  const notification = await notificationService.markAsRead(
    req.userId,
    req.params.notificationId
  );

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Notification marked as read',
    data: { notification },
  });
});

const markAllAsRead = asyncHandler(async (req, res) => {
  const result = await notificationService.markAllAsRead(
    req.userId,
    req.body?.workspaceId || null
  );

  return sendSuccess(res, {
    statusCode: 200,
    message: 'All notifications marked as read',
    data: result,
  });
});

module.exports = {
  listNotifications,
  markAsRead,
  markAllAsRead,
};
