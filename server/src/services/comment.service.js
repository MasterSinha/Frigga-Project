const Comment = require('../models/Comment');
const { Task } = require('../models/Task');
const { WorkspaceMember } = require('../models/WorkspaceMember');
const User = require('../models/User');
const AppError = require('../utils/AppError');
const { buildPagination, buildPaginationMeta } = require('../utils/queryBuilder');
const notificationService = require('./notification.service');
const auditService = require('./audit.service');

async function assertTaskInWorkspace(workspaceId, taskId) {
  const task = await Task.findOne({ _id: taskId, workspaceId })
    .select('_id title workspaceId projectId')
    .lean();
  if (!task) {
    throw new AppError('Task not found', 404, 'TASK_NOT_FOUND');
  }
  return task;
}

async function validateWorkspaceMentions(workspaceId, mentionIds = []) {
  const uniqueIds = [...new Set(mentionIds.filter(Boolean).map(String))];
  if (uniqueIds.length === 0) return [];

  const [members, activeUsers] = await Promise.all([
    WorkspaceMember.find({ workspaceId, userId: { $in: uniqueIds } })
      .select('userId')
      .lean(),
    User.find({ _id: { $in: uniqueIds }, isActive: true })
      .select('_id')
      .lean(),
  ]);

  if (members.length !== uniqueIds.length || activeUsers.length !== uniqueIds.length) {
    throw new AppError(
      'All mentioned users must be active members of this workspace',
      400,
      'INVALID_MENTION'
    );
  }

  return uniqueIds;
}

async function listComments(workspaceId, taskId, { page = 1, limit = 50 }) {
  await assertTaskInWorkspace(workspaceId, taskId);

  const pagination = buildPagination(page, limit);
  const filter = { workspaceId, taskId };

  const [comments, total] = await Promise.all([
    Comment.find(filter)
      .populate('authorId', 'name email avatar')
      .sort({ createdAt: 1 })
      .skip(pagination.skip)
      .limit(pagination.limit)
      .lean(),
    Comment.countDocuments(filter),
  ]);

  return {
    comments,
    meta: buildPaginationMeta(pagination.page, pagination.limit, total),
  };
}

async function createComment(workspaceId, taskId, { body, mentions = [] }, actorUserId) {
  const task = await assertTaskInWorkspace(workspaceId, taskId);
  const validatedMentions = await validateWorkspaceMentions(workspaceId, mentions);

  const comment = await Comment.create({
    workspaceId,
    taskId,
    authorId: actorUserId,
    body,
    mentions: validatedMentions,
    isEdited: false,
  });

  await comment.populate('authorId', 'name email avatar');

  const actorName = comment.authorId?.name || 'A teammate';
  await Promise.all(
    validatedMentions.map((recipientId) =>
      notificationService.createNotification({
        workspaceId,
        recipientId,
        actorId: actorUserId,
        type: 'mention',
        title: 'You were mentioned in a comment',
        message: `${actorName} mentioned you on "${task.title}"`,
        entityType: 'task',
        entityId: task._id,
        dedupeKey: `mention:${comment._id}:${recipientId}`,
      })
    )
  );

  await auditService.recordAuditEvent({
    workspaceId,
    actorId: actorUserId,
    action: 'comment.created',
    entityType: 'comment',
    entityId: comment._id,
    metadata: { taskId: String(task._id), mentionCount: validatedMentions.length },
  });

  return comment.toJSON();
}

async function updateComment(
  workspaceId,
  taskId,
  commentId,
  { body },
  actorUserId,
  actorRole
) {
  await assertTaskInWorkspace(workspaceId, taskId);

  const comment = await Comment.findOne({
    _id: commentId,
    workspaceId,
    taskId,
  });

  if (!comment) {
    throw new AppError('Comment not found', 404, 'COMMENT_NOT_FOUND');
  }

  const isModerator = actorRole === 'owner' || actorRole === 'admin';
  const isAuthor = comment.authorId.equals(actorUserId);

  if (!isModerator && !isAuthor) {
    throw new AppError(
      'You do not have permission to edit this comment',
      403,
      'FORBIDDEN'
    );
  }

  comment.body = body;
  comment.isEdited = true;
  await comment.save();
  await comment.populate('authorId', 'name email avatar');

  await auditService.recordAuditEvent({
    workspaceId,
    actorId: actorUserId,
    action: 'comment.updated',
    entityType: 'comment',
    entityId: comment._id,
    metadata: { taskId: String(taskId) },
  });

  return comment.toJSON();
}

async function deleteComment(
  workspaceId,
  taskId,
  commentId,
  actorUserId,
  actorRole
) {
  await assertTaskInWorkspace(workspaceId, taskId);

  const comment = await Comment.findOne({
    _id: commentId,
    workspaceId,
    taskId,
  });

  if (!comment) {
    throw new AppError('Comment not found', 404, 'COMMENT_NOT_FOUND');
  }

  const isModerator = actorRole === 'owner' || actorRole === 'admin';
  const isAuthor = comment.authorId.equals(actorUserId);

  if (!isModerator && !isAuthor) {
    throw new AppError(
      'You do not have permission to delete this comment',
      403,
      'FORBIDDEN'
    );
  }

  await Comment.deleteOne({ _id: comment._id, workspaceId, taskId });

  await auditService.recordAuditEvent({
    workspaceId,
    actorId: actorUserId,
    action: 'comment.deleted',
    entityType: 'comment',
    entityId: comment._id,
    metadata: { taskId: String(taskId) },
  });

  return { deletedId: comment._id };
}

module.exports = {
  listComments,
  createComment,
  updateComment,
  deleteComment,
};
