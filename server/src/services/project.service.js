const { Project, PRIORITY_WEIGHTS } = require('../models/Project');
const { WorkspaceMember } = require('../models/WorkspaceMember');
const AppError = require('../utils/AppError');
const {
  escapeRegex,
  buildPagination,
  buildPaginationMeta,
  buildSort,
} = require('../utils/queryBuilder');

const SORT_FIELD_MAP = {
  createdAt: 'createdAt',
  updatedAt: 'updatedAt',
  dueDate: 'dueDate',
  priority: 'priorityWeight',
  name: 'name',
};

async function assertWorkspaceMembers(workspaceId, userIds = []) {
  const uniqueIds = [...new Set(userIds.filter(Boolean).map(String))];
  if (uniqueIds.length === 0) return;

  const count = await WorkspaceMember.countDocuments({
    workspaceId,
    userId: { $in: uniqueIds },
  });

  if (count !== uniqueIds.length) {
    throw new AppError(
      'Project owner and members must belong to this workspace',
      400,
      'INVALID_PROJECT_MEMBER'
    );
  }
}

async function createProject(workspaceId, payload, actorUserId, actorRole) {
  if (
    actorRole === 'member' &&
    payload.ownerId &&
    String(payload.ownerId) !== String(actorUserId)
  ) {
    throw new AppError(
      'Only workspace owners or admins can assign a different project owner',
      403,
      'FORBIDDEN'
    );
  }

  const ownerId = payload.ownerId || actorUserId;
  const members = [...new Set((payload.members || []).map(String))];

  await assertWorkspaceMembers(workspaceId, [ownerId, ...members]);

  const project = await Project.create({
    name: payload.name,
    description: payload.description || '',
    workspaceId,
    ownerId,
    createdBy: actorUserId,
    members,
    status: payload.status || 'active',
    priority: payload.priority || 'medium',
    startDate: payload.startDate || null,
    dueDate: payload.dueDate || null,
  });

  // Audit integration point (Phase 5): emit 'project.created' for project._id

  return project.toJSON();
}

async function listProjects(
  workspaceId,
  { page, limit, search, status, priority, ownerId, sortBy, sortOrder }
) {
  const filter = { workspaceId };

  if (status) filter.status = status;
  if (priority) filter.priority = priority;
  if (ownerId) filter.ownerId = ownerId;
  if (search) {
    filter.name = new RegExp(escapeRegex(search), 'i');
  }

  const pagination = buildPagination(page, limit);
  const sort = buildSort(sortBy, sortOrder, SORT_FIELD_MAP, { createdAt: -1 });

  const [projects, total] = await Promise.all([
    Project.find(filter)
      .populate('ownerId', 'name email avatar')
      .populate('createdBy', 'name email avatar')
      .sort(sort)
      .skip(pagination.skip)
      .limit(pagination.limit)
      .lean(),
    Project.countDocuments(filter),
  ]);

  return {
    projects,
    meta: buildPaginationMeta(pagination.page, pagination.limit, total),
  };
}

async function getProjectById(workspaceId, projectId) {
  const project = await Project.findOne({ _id: projectId, workspaceId })
    .populate('ownerId', 'name email avatar')
    .populate('createdBy', 'name email avatar')
    .populate('members', 'name email avatar');

  if (!project) {
    throw new AppError('Project not found', 404, 'PROJECT_NOT_FOUND');
  }

  return project.toJSON();
}

async function updateProject(
  workspaceId,
  projectId,
  updates,
  actorUserId,
  actorRole
) {
  const project = await Project.findOne({ _id: projectId, workspaceId });
  if (!project) {
    throw new AppError('Project not found', 404, 'PROJECT_NOT_FOUND');
  }

  if (actorRole === 'member') {
    const isOwnerOrCreator =
      project.ownerId.equals(actorUserId) || project.createdBy.equals(actorUserId);
    if (!isOwnerOrCreator) {
      throw new AppError(
        'Members can only update projects they own or created',
        403,
        'FORBIDDEN'
      );
    }

    if (updates.ownerId && String(updates.ownerId) !== String(project.ownerId)) {
      throw new AppError(
        'Only workspace owners or admins can transfer project ownership',
        403,
        'FORBIDDEN'
      );
    }
  }

  const nextStartDate =
    updates.startDate !== undefined ? updates.startDate : project.startDate;
  const nextDueDate =
    updates.dueDate !== undefined ? updates.dueDate : project.dueDate;

  if (nextStartDate && nextDueDate && nextDueDate < nextStartDate) {
    throw new AppError(
      'Due date must be on or after start date',
      400,
      'INVALID_DATE_RANGE'
    );
  }

  const membersToCheck = [];
  if (updates.ownerId) membersToCheck.push(updates.ownerId);
  if (updates.members) membersToCheck.push(...updates.members);
  await assertWorkspaceMembers(workspaceId, membersToCheck);

  if (updates.name !== undefined) project.name = updates.name;
  if (updates.description !== undefined) project.description = updates.description;
  if (updates.ownerId !== undefined) project.ownerId = updates.ownerId;
  if (updates.members !== undefined) {
    project.members = [...new Set(updates.members.map(String))];
  }
  if (updates.status !== undefined) project.status = updates.status;
  if (updates.priority !== undefined) {
    project.priority = updates.priority;
    project.priorityWeight = PRIORITY_WEIGHTS[updates.priority];
  }
  if (updates.startDate !== undefined) project.startDate = updates.startDate;
  if (updates.dueDate !== undefined) project.dueDate = updates.dueDate;

  await project.save();

  // Audit integration point (Phase 5): emit 'project.updated',
  // 'project.status_changed', and/or 'project.priority_changed'

  return project.toJSON();
}

async function deleteProject(workspaceId, projectId) {
  const deleted = await Project.findOneAndDelete({ _id: projectId, workspaceId });
  if (!deleted) {
    throw new AppError('Project not found', 404, 'PROJECT_NOT_FOUND');
  }

  // Audit integration point (Phase 5): emit 'project.deleted' for deleted._id

  return { deletedId: deleted._id };
}

module.exports = {
  createProject,
  listProjects,
  getProjectById,
  updateProject,
  deleteProject,
};
