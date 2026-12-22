const express = require('express');
const authenticate = require('../middleware/authenticate');
const validate = require('../middleware/validate');
const {
  requireWorkspaceMembership,
  requireWorkspaceRole,
  requireWorkspaceOwnership,
} = require('../middleware/workspaceRbac');
const {
  workspaceIdOnlySchema,
  createWorkspaceSchema,
  updateWorkspaceSchema,
  listMembersSchema,
  addMemberSchema,
  updateMemberRoleSchema,
  memberIdOnlySchema,
} = require('../validators/workspace.validator');
const workspaceController = require('../controllers/workspace.controller');
const projectRoutes = require('./project.routes');
const { projectTaskRouter, workspaceTaskRouter } = require('./task.routes');
const auditRoutes = require('./audit.routes');
const analyticsRoutes = require('./analytics.routes');

const router = express.Router();

router.use(authenticate);

// Workspace CRUD
router.post('/', validate(createWorkspaceSchema), workspaceController.createWorkspace);
router.get('/', workspaceController.listWorkspaces);

router.get(
  '/:workspaceId',
  validate(workspaceIdOnlySchema),
  requireWorkspaceMembership,
  workspaceController.getWorkspace
);

router.patch(
  '/:workspaceId',
  validate(updateWorkspaceSchema),
  requireWorkspaceMembership,
  requireWorkspaceRole('owner', 'admin'),
  workspaceController.updateWorkspace
);

router.delete(
  '/:workspaceId',
  validate(workspaceIdOnlySchema),
  requireWorkspaceMembership,
  requireWorkspaceOwnership,
  workspaceController.deleteWorkspace
);

// Member management
router.get(
  '/:workspaceId/members',
  validate(listMembersSchema),
  requireWorkspaceMembership,
  workspaceController.listMembers
);

router.post(
  '/:workspaceId/members',
  validate(addMemberSchema),
  requireWorkspaceMembership,
  requireWorkspaceRole('owner', 'admin'),
  workspaceController.addMember
);

router.patch(
  '/:workspaceId/members/:memberId',
  validate(updateMemberRoleSchema),
  requireWorkspaceMembership,
  requireWorkspaceRole('owner', 'admin'),
  workspaceController.updateMemberRole
);

router.delete(
  '/:workspaceId/members/:memberId',
  validate(memberIdOnlySchema),
  requireWorkspaceMembership,
  workspaceController.removeMember
);

// Nested workspace project, task, audit-log, and analytics routes
router.use('/:workspaceId/projects/:projectId/tasks', projectTaskRouter);
router.use('/:workspaceId/projects', projectRoutes);
router.use('/:workspaceId/tasks', workspaceTaskRouter);
router.use('/:workspaceId/audit-logs', auditRoutes);
router.use('/:workspaceId/analytics', analyticsRoutes);

module.exports = router;
