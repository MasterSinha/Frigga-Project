const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const Workspace = require('../models/Workspace');
const { WorkspaceMember } = require('../models/WorkspaceMember');

/**
 * Verify that the target workspace exists and the authenticated user is a member.
 * Attaches req.workspace, req.workspaceId, req.workspaceMembership, and req.workspaceRole.
 */
const requireWorkspaceMembership = asyncHandler(async (req, res, next) => {
  const { workspaceId } = req.params;

  const workspace = await Workspace.findById(workspaceId);
  if (!workspace) {
    throw new AppError('Workspace not found', 404, 'WORKSPACE_NOT_FOUND');
  }

  const membership = await WorkspaceMember.findOne({
    workspaceId: workspace._id,
    userId: req.userId,
  });

  if (!membership) {
    throw new AppError(
      'You do not have access to this workspace',
      403,
      'FORBIDDEN'
    );
  }

  req.workspace = workspace;
  req.workspaceId = workspace._id;
  req.workspaceMembership = membership;
  req.workspaceRole = membership.role;
  next();
});

/**
 * Require the authenticated workspace member to hold one of the allowed roles.
 */
function requireWorkspaceRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.workspaceRole || !allowedRoles.includes(req.workspaceRole)) {
      return next(
        new AppError(
          'You do not have permission to perform this action',
          403,
          'FORBIDDEN'
        )
      );
    }
    return next();
  };
}

/**
 * Require the authenticated user to be the workspace owner.
 */
function requireWorkspaceOwnership(req, res, next) {
  if (
    req.workspaceRole !== 'owner' ||
    !req.workspace ||
    !req.workspace.ownerId.equals(req.userId)
  ) {
    return next(
      new AppError(
        'Only the workspace owner can perform this action',
        403,
        'FORBIDDEN'
      )
    );
  }
  return next();
}

module.exports = {
  requireWorkspaceMembership,
  requireWorkspaceRole,
  requireWorkspaceOwnership,
};
