const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/apiResponse');
const taskService = require('../services/task.service');

const createTask = asyncHandler(async (req, res) => {
  const task = await taskService.createTask(
    req.workspaceId,
    req.params.projectId,
    req.body,
    req.userId
  );

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Task created successfully',
    data: { task },
  });
});

const listProjectTasks = asyncHandler(async (req, res) => {
  const { tasks, columns, meta } = await taskService.listTasks(
    req.workspaceId,
    req.validatedQuery,
    req.params.projectId
  );

  const data = columns ? { tasks, columns } : { tasks };

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Project tasks retrieved successfully',
    data,
    meta,
  });
});

const listWorkspaceTasks = asyncHandler(async (req, res) => {
  const { tasks, columns, meta } = await taskService.listTasks(
    req.workspaceId,
    req.validatedQuery
  );

  const data = columns ? { tasks, columns } : { tasks };

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Workspace tasks retrieved successfully',
    data,
    meta,
  });
});

const getTask = asyncHandler(async (req, res) => {
  const task = await taskService.getTaskById(req.workspaceId, req.params.taskId);

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Task retrieved successfully',
    data: { task },
  });
});

const updateTask = asyncHandler(async (req, res) => {
  const task = await taskService.updateTask(
    req.workspaceId,
    req.params.taskId,
    req.body,
    req.userId,
    req.workspaceRole
  );

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Task updated successfully',
    data: { task },
  });
});

const reorderTask = asyncHandler(async (req, res) => {
  const task = await taskService.reorderTask(
    req.workspaceId,
    req.params.projectId,
    req.body,
    req.userId,
    req.workspaceRole
  );

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Task reordered successfully',
    data: { task },
  });
});

const deleteTask = asyncHandler(async (req, res) => {
  const result = await taskService.deleteTask(
    req.workspaceId,
    req.params.taskId,
    req.userId,
    req.workspaceRole
  );

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Task deleted successfully',
    data: result,
  });
});

module.exports = {
  createTask,
  listProjectTasks,
  listWorkspaceTasks,
  getTask,
  updateTask,
  reorderTask,
  deleteTask,
};
