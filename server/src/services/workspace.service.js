const crypto = require('crypto');
const User = require('../models/User');
const Workspace = require('../models/Workspace');
const { WorkspaceMember } = require('../models/WorkspaceMember');
const { Project } = require('../models/Project');
const { Task } = require('../models/Task');
const Comment = require('../models/Comment');
const { Notification } = require('../models/Notification');
const { NotificationOutbox } = require('../models/NotificationOutbox');
const { AuditLog } = require('../models/AuditLog');
const AppError = require('../utils/AppError');
const { withTransaction } = require('../utils/transaction');
const auditService = require('./audit.service');

function slugifyName(name) {
  const base = String(name)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72);
  return base || 'workspace';
}

async function generateUniqueSlug(name) {
  const base = slugifyName(name);
  const existing = await Workspace.findOne({ slug: base }).lean();
  if (!existing) return base;

  const suffix = crypto.randomBytes(3).toString('hex');
  return `${base}-${suffix}`;
}

async function createWorkspace({ name, description = '' }, ownerId) {
  const slug = await generateUniqueSlug(name);

  const created = await withTransaction(async (session) => {
    const opts = session ? { session } : {};
    const [workspace] = await Workspace.create(
      [{ name, slug, description, ownerId }],
      opts
    );

    const [membership] = await WorkspaceMember.create(
      [
        {
          workspaceId: workspace._id,
          userId: ownerId,
          role: 'owner',
          invitedBy: ownerId,
        },
      ],
      opts
    );

    return {
      workspace: workspace.toJSON(),
      role: membership.role,
    };
  });

  await auditService.recordAuditEvent({
    workspaceId: created.workspace._id,
    actorId: ownerId,
    action: 'workspace.created',
    entityType: 'workspace',
    entityId: created.workspace._id,
    metadata: { name: created.workspace.name, slug: created.workspace.slug },
  });

  return created;
}

async function listUserWorkspaces(userId) {
  const memberships = await WorkspaceMember.find({ userId })
    .populate('workspaceId')
    .sort({ joinedAt: -1 })
    .lean();

  const valid = memberships.filter((m) => m.workspaceId);

  const counts = await WorkspaceMember.aggregate([
    { $match: { workspaceId: { $in: valid.map((m) => m.workspaceId._id) } } },
    { $group: { _id: '$workspaceId', memberCount: { $sum: 1 } } },
  ]);
  const countMap = new Map(counts.map((c) => [String(c._id), c.memberCount]));

  return valid.map((m) => ({
    ...m.workspaceId,
    role: m.role,
    joinedAt: m.joinedAt,
    memberCount: countMap.get(String(m.workspaceId._id)) || 1,
  }));
}

async function getWorkspaceDetails(workspace, membership) {
  const memberCount = await WorkspaceMember.countDocuments({
    workspaceId: workspace._id,
  });

  return {
    ...workspace.toJSON(),
    role: membership.role,
    joinedAt: membership.joinedAt,
    memberCount,
  };
}

async function updateWorkspace(workspaceId, updates, actorUserId = null) {
  const updated = await Workspace.findByIdAndUpdate(
    workspaceId,
    { $set: updates },
    { returnDocument: 'after', runValidators: true }
  );

  if (!updated) {
    throw new AppError('Workspace not found', 404, 'WORKSPACE_NOT_FOUND');
  }

  if (actorUserId) {
    await auditService.recordAuditEvent({
      workspaceId,
      actorId: actorUserId,
      action: 'workspace.updated',
      entityType: 'workspace',
      entityId: workspaceId,
      metadata: { updatedFields: Object.keys(updates) },
    });
  }

  return updated.toJSON();
}

async function deleteWorkspace(workspaceId) {
  return withTransaction(async (session) => {
    const opts = session ? { session } : {};
    await AuditLog.deleteMany({ workspaceId }, opts);
    await NotificationOutbox.deleteMany({ workspaceId }, opts);
    await Notification.deleteMany({ workspaceId }, opts);
    await Comment.deleteMany({ workspaceId }, opts);
    await Task.deleteMany({ workspaceId }, opts);
    await Project.deleteMany({ workspaceId }, opts);
    await WorkspaceMember.deleteMany({ workspaceId }, opts);
    const deleted = await Workspace.findByIdAndDelete(workspaceId, opts);
    if (!deleted) {
      throw new AppError('Workspace not found', 404, 'WORKSPACE_NOT_FOUND');
    }
    return { deletedId: deleted._id };
  });
}

async function listMembers(workspaceId, { page = 1, limit = 20, search, role }) {
  const filter = { workspaceId };
  if (role) {
    filter.role = role;
  }

  if (search) {
    const safeRegex = new RegExp(
      search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
      'i'
    );
    const matchingUsers = await User.find({
      $or: [{ name: safeRegex }, { email: safeRegex }],
    })
      .select('_id')
      .lean();
    filter.userId = { $in: matchingUsers.map((u) => u._id) };
  }

  const skip = (page - 1) * limit;
  const [members, total] = await Promise.all([
    WorkspaceMember.find(filter)
      .populate('userId', 'name email avatar jobTitle isActive')
      .sort({ joinedAt: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    WorkspaceMember.countDocuments(filter),
  ]);

  const formatted = members.map((m) => ({
    id: m._id,
    workspaceId: m.workspaceId,
    role: m.role,
    joinedAt: m.joinedAt,
    user: m.userId,
  }));

  return {
    members: formatted,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

async function addMember(workspaceId, { email, role }, actorUserId) {
  const user = await User.findOne({ email }).lean();
  if (!user) {
    throw new AppError(
      'No registered user found with that email address',
      404,
      'USER_NOT_FOUND'
    );
  }

  if (!user.isActive) {
    throw new AppError(
      'Cannot add an inactive user to a workspace',
      400,
      'USER_INACTIVE'
    );
  }

  const existing = await WorkspaceMember.findOne({
    workspaceId,
    userId: user._id,
  }).lean();

  if (existing) {
    throw new AppError(
      'User is already a member of this workspace',
      409,
      'ALREADY_MEMBER'
    );
  }

  const membership = await WorkspaceMember.create({
    workspaceId,
    userId: user._id,
    role,
    invitedBy: actorUserId,
  });

  await auditService.recordAuditEvent({
    workspaceId,
    actorId: actorUserId,
    action: 'member.added',
    entityType: 'member',
    entityId: membership._id,
    metadata: { targetUserId: String(user._id), role },
  });

  return {
    id: membership._id,
    workspaceId: membership.workspaceId,
    role: membership.role,
    joinedAt: membership.joinedAt,
    user: {
      _id: user._id,
      name: user.name,
      email: user.email,
      avatar: user.avatar,
      jobTitle: user.jobTitle,
    },
  };
}

async function updateMemberRole(
  workspaceId,
  memberId,
  newRole,
  actorMembership
) {
  const target = await WorkspaceMember.findOne({
    _id: memberId,
    workspaceId,
  });

  if (!target) {
    throw new AppError('Workspace member not found', 404, 'MEMBER_NOT_FOUND');
  }

  const actorRole = actorMembership.role;
  const isSelf = target._id.equals(actorMembership._id);

  // Admins cannot modify an owner or grant owner permissions
  if (actorRole === 'admin') {
    if (target.role === 'owner' || newRole === 'owner') {
      throw new AppError(
        'Admins cannot modify an owner or assign the owner role',
        403,
        'FORBIDDEN'
      );
    }
  }

  // Last-owner protection
  if (target.role === 'owner' && newRole !== 'owner') {
    const ownerCount = await WorkspaceMember.countDocuments({
      workspaceId,
      role: 'owner',
    });
    if (ownerCount <= 1) {
      throw new AppError(
        'Cannot demote the last remaining workspace owner. Transfer ownership first.',
        400,
        'LAST_OWNER_PROTECTED'
      );
    }
  }

  // Explicit ownership transfer when an owner promotes another member to owner
  if (newRole === 'owner' && !isSelf) {
    if (actorRole !== 'owner') {
      throw new AppError(
        'Only the workspace owner can transfer ownership',
        403,
        'FORBIDDEN'
      );
    }

    const transferred = await withTransaction(async (session) => {
      const opts = session ? { session } : {};
      target.role = 'owner';
      await target.save(opts);

      await WorkspaceMember.updateOne(
        { _id: actorMembership._id },
        { $set: { role: 'admin' } },
        opts
      );

      await Workspace.updateOne(
        { _id: workspaceId },
        { $set: { ownerId: target.userId } },
        opts
      );

      return {
        id: target._id,
        workspaceId: target.workspaceId,
        userId: target.userId,
        role: target.role,
        ownershipTransferred: true,
      };
    });

    await auditService.recordAuditEvent({
      workspaceId,
      actorId: actorMembership.userId,
      action: 'member.ownership_transferred',
      entityType: 'member',
      entityId: target._id,
      metadata: { newOwnerUserId: String(target.userId) },
    });

    return transferred;
  }

  const previousRole = target.role;
  target.role = newRole;
  await target.save();

  await auditService.recordAuditEvent({
    workspaceId,
    actorId: actorMembership.userId,
    action: 'member.role_changed',
    entityType: 'member',
    entityId: target._id,
    metadata: { targetUserId: String(target.userId), previousRole, newRole },
  });

  return {
    id: target._id,
    workspaceId: target.workspaceId,
    userId: target.userId,
    role: target.role,
  };
}

async function removeMember(workspaceId, memberId, actorMembership) {
  const target = await WorkspaceMember.findOne({
    _id: memberId,
    workspaceId,
  });

  if (!target) {
    throw new AppError('Workspace member not found', 404, 'MEMBER_NOT_FOUND');
  }

  const isSelf = target._id.equals(actorMembership._id);
  const actorRole = actorMembership.role;

  // Non-admin/non-owner can only remove themselves (leave workspace)
  if (!isSelf && !['owner', 'admin'].includes(actorRole)) {
    throw new AppError(
      'You do not have permission to remove members',
      403,
      'FORBIDDEN'
    );
  }

  // Admins cannot remove owners
  if (actorRole === 'admin' && target.role === 'owner') {
    throw new AppError(
      'Admins cannot remove a workspace owner',
      403,
      'FORBIDDEN'
    );
  }

  // Last-owner protection
  if (target.role === 'owner') {
    const ownerCount = await WorkspaceMember.countDocuments({
      workspaceId,
      role: 'owner',
    });
    if (ownerCount <= 1) {
      throw new AppError(
        'Cannot remove the last remaining workspace owner. Transfer ownership or delete the workspace.',
        400,
        'LAST_OWNER_PROTECTED'
      );
    }
  }

  await WorkspaceMember.deleteOne({ _id: target._id, workspaceId });
  await Task.updateMany(
    { workspaceId, assignedTo: target.userId },
    { $set: { assignedTo: null } }
  );

  await auditService.recordAuditEvent({
    workspaceId,
    actorId: actorMembership.userId,
    action: 'member.removed',
    entityType: 'member',
    entityId: target._id,
    metadata: { removedUserId: String(target.userId), selfLeave: isSelf },
  });

  return { removedId: target._id };
}

module.exports = {
  createWorkspace,
  listUserWorkspaces,
  getWorkspaceDetails,
  updateWorkspace,
  deleteWorkspace,
  listMembers,
  addMember,
  updateMemberRole,
  removeMember,
};
