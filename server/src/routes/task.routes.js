const express = require('express');
const validate = require('../middleware/validate');
const {
  requireWorkspaceMembership,
  requireWorkspaceRole,
} = require('../middleware/workspaceRbac');
const {
  createTaskSchema,
  updateTaskSchema,
  reorderTaskSchema,
  listProjectTasksSchema,
  listWorkspaceTasksSchema,
  taskIdOnlySchema,
} = require('../validators/task.validator');
const taskController = require('../controllers/task.controller');
const commentRoutes = require('./comment.routes');

const projectTaskRouter = express.Router({ mergeParams: true });
projectTaskRouter.use(requireWorkspaceMembership);

projectTaskRouter.post(
  '/',
  validate(createTaskSchema),
  requireWorkspaceRole('owner', 'admin', 'member'),
  taskController.createTask
);

projectTaskRouter.get(
  '/',
  validate(listProjectTasksSchema),
  taskController.listProjectTasks
);

projectTaskRouter.patch(
  '/reorder',
  validate(reorderTaskSchema),
  requireWorkspaceRole('owner', 'admin', 'member'),
  taskController.reorderTask
);

const workspaceTaskRouter = express.Router({ mergeParams: true });
workspaceTaskRouter.use(requireWorkspaceMembership);

workspaceTaskRouter.get(
  '/',
  validate(listWorkspaceTasksSchema),
  taskController.listWorkspaceTasks
);

workspaceTaskRouter.get(
  '/:taskId',
  validate(taskIdOnlySchema),
  taskController.getTask
);

workspaceTaskRouter.patch(
  '/:taskId',
  validate(updateTaskSchema),
  requireWorkspaceRole('owner', 'admin', 'member'),
  taskController.updateTask
);

workspaceTaskRouter.delete(
  '/:taskId',
  validate(taskIdOnlySchema),
  requireWorkspaceRole('owner', 'admin', 'member'),
  taskController.deleteTask
);

workspaceTaskRouter.use('/:taskId/comments', commentRoutes);

module.exports = { projectTaskRouter, workspaceTaskRouter };
