const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/apiResponse');
const commentService = require('../services/comment.service');

const listComments = asyncHandler(async (req, res) => {
  const { comments, meta } = await commentService.listComments(
    req.workspaceId,
    req.params.taskId,
    req.validatedQuery
  );

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Comments retrieved successfully',
    data: { comments },
    meta,
  });
});

const createComment = asyncHandler(async (req, res) => {
  const comment = await commentService.createComment(
    req.workspaceId,
    req.params.taskId,
    req.body,
    req.userId
  );

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Comment created successfully',
    data: { comment },
  });
});

const updateComment = asyncHandler(async (req, res) => {
  const comment = await commentService.updateComment(
    req.workspaceId,
    req.params.taskId,
    req.params.commentId,
    req.body,
    req.userId,
    req.workspaceRole
  );

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Comment updated successfully',
    data: { comment },
  });
});

const deleteComment = asyncHandler(async (req, res) => {
  const result = await commentService.deleteComment(
    req.workspaceId,
    req.params.taskId,
    req.params.commentId,
    req.userId,
    req.workspaceRole
  );

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Comment deleted successfully',
    data: result,
  });
});

module.exports = {
  listComments,
  createComment,
  updateComment,
  deleteComment,
};
