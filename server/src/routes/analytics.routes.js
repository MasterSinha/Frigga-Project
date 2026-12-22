const express = require('express');
const validate = require('../middleware/validate');
const { requireWorkspaceMembership } = require('../middleware/workspaceRbac');
const { analyticsSchema } = require('../validators/analytics.validator');
const analyticsController = require('../controllers/analytics.controller');

const router = express.Router({ mergeParams: true });

router.use(requireWorkspaceMembership);

router.get('/', validate(analyticsSchema), analyticsController.getWorkspaceAnalytics);

module.exports = router;
