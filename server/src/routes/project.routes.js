const express = require('express');
const validate = require('../middleware/validate');
const {
  requireWorkspaceMembership,
  requireWorkspaceRole,
} = require('../middleware/workspaceRbac');
const {
  createProjectSchema,
  updateProjectSchema,
  listProjectsSchema,
  projectIdOnlySchema,
} = require('../validators/project.validator');
const projectController = require('../controllers/project.controller');

const router = express.Router({ mergeParams: true });

router.use(requireWorkspaceMembership);

router.post(
  '/',
  validate(createProjectSchema),
  requireWorkspaceRole('owner', 'admin', 'member'),
  projectController.createProject
);

router.get(
  '/',
  validate(listProjectsSchema),
  projectController.listProjects
);

router.get(
  '/:projectId',
  validate(projectIdOnlySchema),
  projectController.getProject
);

router.patch(
  '/:projectId',
  validate(updateProjectSchema),
  requireWorkspaceRole('owner', 'admin', 'member'),
  projectController.updateProject
);

router.delete(
  '/:projectId',
  validate(projectIdOnlySchema),
  requireWorkspaceRole('owner', 'admin'),
  projectController.deleteProject
);

module.exports = router;
