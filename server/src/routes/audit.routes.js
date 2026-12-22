const express = require('express');
const validate = require('../middleware/validate');
const {
  requireWorkspaceMembership,
  requireWorkspaceRole,
} = require('../middleware/workspaceRbac');
const { listAuditLogsSchema } = require('../validators/audit.validator');
const auditController = require('../controllers/audit.controller');

const router = express.Router({ mergeParams: true });

router.use(requireWorkspaceMembership);

router.get(
  '/',
  validate(listAuditLogsSchema),
  requireWorkspaceRole('owner', 'admin'),
  auditController.listAuditLogs
);

module.exports = router;
