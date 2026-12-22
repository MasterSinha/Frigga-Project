const { Notification } = require('../models/Notification');
const AppError = require('../utils/AppError');
const { buildPagination, buildPaginationMeta } = require('../utils/queryBuilder');
const notificationOutboxService = require('./notificationOutbox.service');

/**
 * Enqueue a notification event into the persistent outbox and attempt immediate delivery.
 * Excludes self-notifications and guarantees primary domain writes never fail on delivery errors.
 */
async function createNotification({
  workspaceId,
  recipientId,
  actorId,
  type,
  title,
  message,
  entityType,
  entityId,
  dedupeKey = null,
}) {
  return notificationOutboxService.enqueueAndDispatch({
    eventId: dedupeKey,
    workspaceId,
    recipientId,
    actorId,
    type,
    title,
    message,
    entityType,
    entityId,
  });
}

async function listNotifications(
  recipientId,
  { page = 1, limit = 20, unreadOnly = false, workspaceId }
) {
  const filter = { recipientId };
  if (unreadOnly) filter.isRead = false;
  if (workspaceId) filter.workspaceId = workspaceId;

  const pagination = buildPagination(page, limit);

  const [notifications, total, unreadCount] = await Promise.all([
    Notification.find(filter)
      .populate('actorId', 'name email avatar')
      .sort({ createdAt: -1 })
      .skip(pagination.skip)
      .limit(pagination.limit)
      .lean(),
    Notification.countDocuments(filter),
    Notification.countDocuments({ recipientId, isRead: false }),
  ]);

  const sanitized = notifications.map((n) => {
    const copy = { ...n };
    delete copy.dedupeKey;
    delete copy.__v;
    return copy;
  });

  return {
    notifications: sanitized,
    unreadCount,
    meta: buildPaginationMeta(pagination.page, pagination.limit, total),
  };
}

async function markAsRead(recipientId, notificationId) {
  const updated = await Notification.findOneAndUpdate(
    { _id: notificationId, recipientId },
    { $set: { isRead: true, readAt: new Date() } },
    { returnDocument: 'after' }
  ).populate('actorId', 'name email avatar');

  if (!updated) {
    throw new AppError(
      'Notification not found',
      404,
      'NOTIFICATION_NOT_FOUND'
    );
  }

  return updated.toJSON();
}

async function markAllAsRead(recipientId, workspaceId = null) {
  const filter = { recipientId, isRead: false };
  if (workspaceId) {
    filter.workspaceId = workspaceId;
  }

  const result = await Notification.updateMany(filter, {
    $set: { isRead: true, readAt: new Date() },
  });

  return { modifiedCount: result.modifiedCount || 0 };
}

module.exports = {
  createNotification,
  listNotifications,
  markAsRead,
  markAllAsRead,
};
