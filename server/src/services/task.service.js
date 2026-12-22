const { Task, TASK_STATUSES, PRIORITY_WEIGHTS } = require('../models/Task');
const Comment = require('../models/Comment');
const { Project } = require('../models/Project');
const { WorkspaceMember } = require('../models/WorkspaceMember');
const AppError = require('../utils/AppError');
const { withTransaction } = require('../utils/transaction');
const notificationService = require('./notification.service');
const auditService = require('./audit.service');
const {
  escapeRegex,
  buildPagination,
  buildPaginationMeta,
  buildSort,
} = require('../utils/queryBuilder');

const SORT_FIELD_MAP = {
  createdAt: 'createdAt',
  updatedAt: 'updatedAt',
  dueDate: 'dueDate',
  priority: 'priorityWeight',
  position: 'position',
  title: 'title',
};

async function assertAssigneeInWorkspace(workspaceId, assignedTo) {
  if (!assignedTo) return;
  const member = await WorkspaceMember.findOne({
    workspaceId,
    userId: assignedTo,
  }).lean();

  if (!member) {
    throw new AppError(
      'Assignee must be a member of this workspace',
      400,
      'INVALID_ASSIGNEE'
    );
  }
}

async function assertProjectInWorkspace(workspaceId, projectId) {
  const project = await Project.findOne({ _id: projectId, workspaceId });
  if (!project) {
    throw new AppError('Project not found in this workspace', 404, 'PROJECT_NOT_FOUND');
  }
  return project;
}

async function canMemberMutateTask(task, userId, { isDelete = false } = {}) {
  const project = await Project.findOne({
    _id: task.projectId,
    workspaceId: task.workspaceId,
  })
    .select('ownerId')
    .lean();

  const isProjectOwner = project && project.ownerId.equals(userId);
  const isCreator = task.createdBy.equals(userId);
  const isAssignee = task.assignedTo && task.assignedTo.equals(userId);

  if (isDelete) {
    return isProjectOwner || isCreator;
  }
  return isProjectOwner || isCreator || isAssignee;
}

async function reindexColumn(workspaceId, projectId, status, session, excludeTaskId = null) {
  const query = { workspaceId, projectId, status };
  if (excludeTaskId) {
    query._id = { $ne: excludeTaskId };
  }

  const tasks = await Task.find(query, null, session ? { session } : {})
    .sort({ position: 1, updatedAt: 1 })
    .select('_id position')
    .lean();

  const ops = [];
  tasks.forEach((t, idx) => {
    if (t.position !== idx) {
      ops.push({
        updateOne: {
          filter: { _id: t._id },
          update: { $set: { position: idx } },
        },
      });
    }
  });

  if (ops.length > 0) {
    await Task.bulkWrite(ops, session ? { session } : {});
  }
  return tasks;
}

async function moveTaskToPosition(task, targetStatus, targetPosition, session) {
  const sourceStatus = task.status;
  const workspaceId = task.workspaceId;
  const projectId = task.projectId;

  if (sourceStatus !== targetStatus) {
    await reindexColumn(workspaceId, projectId, sourceStatus, session, task._id);
  }

  const targetTasks = await Task.find(
    {
      workspaceId,
      projectId,
      status: targetStatus,
      _id: { $ne: task._id },
    },
    null,
    session ? { session } : {}
  )
    .sort({ position: 1, updatedAt: 1 })
    .select('_id position')
    .lean();

  const clampedPos = Math.max(0, Math.min(targetPosition, targetTasks.length));

  const orderedIds = targetTasks.map((t) => t._id);
  orderedIds.splice(clampedPos, 0, task._id);

  const now = new Date();
  const completedAt =
    targetStatus === 'done'
      ? task.completedAt || now
      : null;

  const ops = orderedIds.map((id, idx) => {
    if (String(id) === String(task._id)) {
      return {
        updateOne: {
          filter: { _id: id },
          update: {
            $set: {
              status: targetStatus,
              position: idx,
              completedAt,
            },
          },
        },
      };
    }
    return {
      updateOne: {
        filter: { _id: id },
        update: { $set: { position: idx } },
      },
    };
  });

  await Task.bulkWrite(ops, session ? { session } : {});
}

async function createTask(workspaceId, projectId, payload, actorUserId) {
  await assertProjectInWorkspace(workspaceId, projectId);
  await assertAssigneeInWorkspace(workspaceId, payload.assignedTo);

  const status = payload.status || 'todo';

  const lastTask = await Task.findOne({ workspaceId, projectId, status })
    .sort({ position: -1 })
    .select('position')
    .lean();
  const nextPosition = lastTask ? lastTask.position + 1 : 0;

  const task = await Task.create({
    title: payload.title,
    description: payload.description || '',
    workspaceId,
    projectId,
    createdBy: actorUserId,
    assignedTo: payload.assignedTo || null,
    status,
    priority: payload.priority || 'medium',
    startDate: payload.startDate || null,
    dueDate: payload.dueDate || null,
    completedAt: status === 'done' ? new Date() : null,
    labels: [...new Set(payload.labels || [])],
    position: nextPosition,
  });

  if (task.assignedTo) {
    await notificationService.createNotification({
      workspaceId,
      recipientId: task.assignedTo,
      actorId: actorUserId,
      type: 'task_assigned',
      title: 'New task assigned to you',
      message: `You were assigned to "${task.title}"`,
      entityType: 'task',
      entityId: task._id,
      dedupeKey: `task_assigned:${task._id}:${task.assignedTo}:create`,
    });
  }

  await auditService.recordAuditEvent({
    workspaceId,
    actorId: actorUserId,
    action: 'task.created',
    entityType: 'task',
    entityId: task._id,
    metadata: { title: task.title, status: task.status, priority: task.priority },
  });

  return task.toJSON();
}

async function listTasks(workspaceId, query, forcedProjectId = null) {
  const projectId = forcedProjectId || query.projectId;
  if (forcedProjectId) {
    await assertProjectInWorkspace(workspaceId, forcedProjectId);
  }

  const filter = { workspaceId };
  if (projectId) filter.projectId = projectId;
  if (query.status) filter.status = query.status;
  if (query.priority) filter.priority = query.priority;
  if (query.assignedTo) filter.assignedTo = query.assignedTo;

  if (query.overdue === true) {
    filter.dueDate = { $lt: new Date() };
    filter.status = query.status ? query.status : { $ne: 'done' };
  } else if (query.dueBefore || query.dueAfter) {
    filter.dueDate = {};
    if (query.dueBefore) filter.dueDate.$lte = query.dueBefore;
    if (query.dueAfter) filter.dueDate.$gte = query.dueAfter;
  }

  if (query.search) {
    const safeRegex = new RegExp(escapeRegex(query.search), 'i');
    filter.$or = [{ title: safeRegex }, { description: safeRegex }];
  }

  const pagination = buildPagination(query.page, query.limit);
  const sort = buildSort(query.sortBy, query.sortOrder, SORT_FIELD_MAP, {
    position: 1,
  });

  const [tasks, total] = await Promise.all([
    Task.find(filter)
      .populate('assignedTo', 'name email avatar')
      .populate('createdBy', 'name email avatar')
      .populate('projectId', 'name status')
      .sort(sort)
      .skip(pagination.skip)
      .limit(pagination.limit)
      .lean(),
    Task.countDocuments(filter),
  ]);

  let columns = undefined;
  if (query.groupBy === 'status') {
    columns = Object.fromEntries(TASK_STATUSES.map((s) => [s, []]));
    for (const t of tasks) {
      if (columns[t.status]) {
        columns[t.status].push(t);
      }
    }
  }

  return {
    tasks,
    columns,
    meta: buildPaginationMeta(pagination.page, pagination.limit, total),
  };
}

async function getTaskById(workspaceId, taskId) {
  const task = await Task.findOne({ _id: taskId, workspaceId })
    .populate('assignedTo', 'name email avatar')
    .populate('createdBy', 'name email avatar')
    .populate('projectId', 'name status ownerId');

  if (!task) {
    throw new AppError('Task not found', 404, 'TASK_NOT_FOUND');
  }

  return task.toJSON();
}

async function updateTask(
  workspaceId,
  taskId,
  updates,
  actorUserId,
  actorRole
) {
  const task = await Task.findOne({ _id: taskId, workspaceId });
  if (!task) {
    throw new AppError('Task not found', 404, 'TASK_NOT_FOUND');
  }

  if (actorRole === 'member') {
    const allowed = await canMemberMutateTask(task, actorUserId, {
      isDelete: false,
    });
    if (!allowed) {
      throw new AppError(
        'You do not have permission to update this task',
        403,
        'FORBIDDEN'
      );
    }
  }

  const nextStartDate =
    updates.startDate !== undefined ? updates.startDate : task.startDate;
  const nextDueDate =
    updates.dueDate !== undefined ? updates.dueDate : task.dueDate;

  if (nextStartDate && nextDueDate && nextDueDate < nextStartDate) {
    throw new AppError(
      'Due date must be on or after start date',
      400,
      'INVALID_DATE_RANGE'
    );
  }

  const previousAssignee = task.assignedTo ? String(task.assignedTo) : null;
  const previousStatus = task.status;

  if (updates.assignedTo !== undefined) {
    await assertAssigneeInWorkspace(workspaceId, updates.assignedTo);
    task.assignedTo = updates.assignedTo;
  }

  if (updates.title !== undefined) task.title = updates.title;
  if (updates.description !== undefined) task.description = updates.description;
  if (updates.priority !== undefined) {
    task.priority = updates.priority;
    task.priorityWeight = PRIORITY_WEIGHTS[updates.priority];
  }
  if (updates.startDate !== undefined) task.startDate = updates.startDate;
  if (updates.dueDate !== undefined) task.dueDate = updates.dueDate;
  if (updates.labels !== undefined) task.labels = [...new Set(updates.labels)];

  const statusChanged =
    updates.status !== undefined && updates.status !== previousStatus;
  const positionChanged = updates.position !== undefined;

  if (statusChanged || positionChanged) {
    const targetStatus = updates.status || task.status;
    let targetPosition = updates.position;

    await withTransaction(async (session) => {
      await task.save(session ? { session } : {});
      if (targetPosition === undefined) {
        const count = await Task.countDocuments(
          {
            workspaceId,
            projectId: task.projectId,
            status: targetStatus,
            _id: { $ne: task._id },
          },
          session ? { session } : {}
        );
        targetPosition = count;
      }
      await moveTaskToPosition(task, targetStatus, targetPosition, session);
    });
  } else {
    await task.save();
  }

  const nextAssignee = task.assignedTo ? String(task.assignedTo) : null;
  if (nextAssignee && nextAssignee !== previousAssignee) {
    await notificationService.createNotification({
      workspaceId,
      recipientId: nextAssignee,
      actorId: actorUserId,
      type: 'task_assigned',
      title: 'Task assigned to you',
      message: `You were assigned to "${task.title}"`,
      entityType: 'task',
      entityId: task._id,
      dedupeKey: `task_assigned:${task._id}:${nextAssignee}:${Date.now()}`,
    });
  }

  if (statusChanged) {
    const recipients = [
      ...new Set([nextAssignee, String(task.createdBy)].filter(Boolean)),
    ];
    await Promise.all(
      recipients.map((recipientId) =>
        notificationService.createNotification({
          workspaceId,
          recipientId,
          actorId: actorUserId,
          type: 'task_status_changed',
          title: 'Task status updated',
          message: `"${task.title}" moved from ${previousStatus} to ${updates.status}`,
          entityType: 'task',
          entityId: task._id,
        })
      )
    );
  }

  await auditService.recordAuditEvent({
    workspaceId,
    actorId: actorUserId,
    action: statusChanged ? 'task.status_changed' : 'task.updated',
    entityType: 'task',
    entityId: task._id,
    metadata: {
      updatedFields: Object.keys(updates),
      ...(statusChanged ? { from: previousStatus, to: updates.status } : {}),
    },
  });

  return getTaskById(workspaceId, task._id);
}

async function reorderTask(
  workspaceId,
  projectId,
  { taskId, targetStatus, targetPosition },
  actorUserId,
  actorRole
) {
  await assertProjectInWorkspace(workspaceId, projectId);

  const task = await Task.findOne({ _id: taskId, workspaceId, projectId });
  if (!task) {
    throw new AppError('Task not found in this project', 404, 'TASK_NOT_FOUND');
  }

  if (actorRole === 'member') {
    const allowed = await canMemberMutateTask(task, actorUserId, {
      isDelete: false,
    });
    if (!allowed) {
      throw new AppError(
        'You do not have permission to move this task',
        403,
        'FORBIDDEN'
      );
    }
  }

  const previousStatus = task.status;

  await withTransaction(async (session) => {
    await moveTaskToPosition(task, targetStatus, targetPosition, session);
  });

  if (previousStatus !== targetStatus) {
    const recipients = [
      ...new Set(
        [
          task.assignedTo ? String(task.assignedTo) : null,
          String(task.createdBy),
        ].filter(Boolean)
      ),
    ];
    await Promise.all(
      recipients.map((recipientId) =>
        notificationService.createNotification({
          workspaceId,
          recipientId,
          actorId: actorUserId,
          type: 'task_status_changed',
          title: 'Task status updated',
          message: `"${task.title}" moved from ${previousStatus} to ${targetStatus}`,
          entityType: 'task',
          entityId: task._id,
        })
      )
    );
  }

  await auditService.recordAuditEvent({
    workspaceId,
    actorId: actorUserId,
    action: 'task.reordered',
    entityType: 'task',
    entityId: task._id,
    metadata: {
      fromStatus: previousStatus,
      toStatus: targetStatus,
      targetPosition,
    },
  });

  return getTaskById(workspaceId, task._id);
}

async function deleteTask(workspaceId, taskId, actorUserId, actorRole) {
  const task = await Task.findOne({ _id: taskId, workspaceId });
  if (!task) {
    throw new AppError('Task not found', 404, 'TASK_NOT_FOUND');
  }

  if (actorRole === 'member') {
    const allowed = await canMemberMutateTask(task, actorUserId, {
      isDelete: true,
    });
    if (!allowed) {
      throw new AppError(
        'Only workspace admins, project owners, or the task creator can delete this task',
        403,
        'FORBIDDEN'
      );
    }
  }

  await withTransaction(async (session) => {
    const opts = session ? { session } : {};
    await Comment.deleteMany({ taskId: task._id, workspaceId }, opts);
    await Task.deleteOne({ _id: task._id, workspaceId }, opts);
    await reindexColumn(workspaceId, task.projectId, task.status, session);
  });

  await auditService.recordAuditEvent({
    workspaceId,
    actorId: actorUserId,
    action: 'task.deleted',
    entityType: 'task',
    entityId: task._id,
    metadata: { title: task.title },
  });

  return { deletedId: task._id };
}

module.exports = {
  createTask,
  listTasks,
  getTaskById,
  updateTask,
  reorderTask,
  deleteTask,
};
