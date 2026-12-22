const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/apiResponse');
const projectService = require('../services/project.service');

const createProject = asyncHandler(async (req, res) => {
  const project = await projectService.createProject(
    req.workspaceId,
    req.body,
    req.userId,
    req.workspaceRole
  );

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Project created successfully',
    data: { project },
  });
});

const listProjects = asyncHandler(async (req, res) => {
  const { projects, meta } = await projectService.listProjects(
    req.workspaceId,
    req.validatedQuery
  );

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Projects retrieved successfully',
    data: { projects },
    meta,
  });
});

const getProject = asyncHandler(async (req, res) => {
  const project = await projectService.getProjectById(
    req.workspaceId,
    req.params.projectId
  );

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Project retrieved successfully',
    data: { project },
  });
});

const updateProject = asyncHandler(async (req, res) => {
  const project = await projectService.updateProject(
    req.workspaceId,
    req.params.projectId,
    req.body,
    req.userId,
    req.workspaceRole
  );

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Project updated successfully',
    data: { project },
  });
});

const deleteProject = asyncHandler(async (req, res) => {
  const result = await projectService.deleteProject(
    req.workspaceId,
    req.params.projectId,
    req.userId
  );

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Project deleted successfully',
    data: result,
  });
});

module.exports = {
  createProject,
  listProjects,
  getProject,
  updateProject,
  deleteProject,
};
