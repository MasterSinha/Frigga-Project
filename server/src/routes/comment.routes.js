const express = require('express');
const validate = require('../middleware/validate');
const {
  requireWorkspaceMembership,
  requireWorkspaceRole,
} = require('../middleware/workspaceRbac');
const {
  listCommentsSchema,
  createCommentSchema,
  updateCommentSchema,
  deleteCommentSchema,
} = require('../validators/comment.validator');
const commentController = require('../controllers/comment.controller');

const router = express.Router({ mergeParams: true });

router.use(requireWorkspaceMembership);

router.get('/', validate(listCommentsSchema), commentController.listComments);

router.post(
  '/',
  validate(createCommentSchema),
  requireWorkspaceRole('owner', 'admin', 'member'),
  commentController.createComment
);

router.patch(
  '/:commentId',
  validate(updateCommentSchema),
  requireWorkspaceRole('owner', 'admin', 'member'),
  commentController.updateComment
);

router.delete(
  '/:commentId',
  validate(deleteCommentSchema),
  requireWorkspaceRole('owner', 'admin', 'member'),
  commentController.deleteComment
);

module.exports = router;
