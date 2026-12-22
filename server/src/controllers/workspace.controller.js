const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/apiResponse');
const workspaceService = require('../services/workspace.service');

const createWorkspace = asyncHandler(async (req, res) => {
  const result = await workspaceService.createWorkspace(req.body, req.userId);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Workspace created successfully',
    data: result,
  });
});

const listWorkspaces = asyncHandler(async (req, res) => {
  const workspaces = await workspaceService.listUserWorkspaces(req.userId);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Workspaces retrieved successfully',
    data: { workspaces },
  });
});

const getWorkspace = asyncHandler(async (req, res) => {
  const workspace = await workspaceService.getWorkspaceDetails(
    req.workspace,
    req.workspaceMembership
  );
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Workspace retrieved successfully',
    data: { workspace },
  });
});

const updateWorkspace = asyncHandler(async (req, res) => {
  const workspace = await workspaceService.updateWorkspace(
    req.workspaceId,
    req.body,
    req.userId
  );
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Workspace updated successfully',
    data: { workspace },
  });
});

const deleteWorkspace = asyncHandler(async (req, res) => {
  const result = await workspaceService.deleteWorkspace(req.workspaceId);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Workspace deleted successfully',
    data: result,
  });
});

const listMembers = asyncHandler(async (req, res) => {
  const { members, meta } = await workspaceService.listMembers(
    req.workspaceId,
    req.validatedQuery
  );
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Workspace members retrieved successfully',
    data: { members },
    meta,
  });
});

const addMember = asyncHandler(async (req, res) => {
  const member = await workspaceService.addMember(
    req.workspaceId,
    req.body,
    req.userId
  );
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Member added to workspace',
    data: { member },
  });
});

const updateMemberRole = asyncHandler(async (req, res) => {
  const member = await workspaceService.updateMemberRole(
    req.workspaceId,
    req.params.memberId,
    req.body.role,
    req.workspaceMembership
  );
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Member role updated successfully',
    data: { member },
  });
});

const removeMember = asyncHandler(async (req, res) => {
  const result = await workspaceService.removeMember(
    req.workspaceId,
    req.params.memberId,
    req.workspaceMembership
  );
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Member removed from workspace',
    data: result,
  });
});

module.exports = {
  createWorkspace,
  listWorkspaces,
  getWorkspace,
  updateWorkspace,
  deleteWorkspace,
  listMembers,
  addMember,
  updateMemberRole,
  removeMember,
};
