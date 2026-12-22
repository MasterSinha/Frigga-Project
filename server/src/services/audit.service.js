const { AuditLog } = require('../models/AuditLog');
const { logger, sanitizeMeta } = require('../utils/logger');
const { buildPagination, buildPaginationMeta } = require('../utils/queryBuilder');

/**
 * Record an immutable audit log entry with metadata sanitization and idempotency.
 * Persistence failures are logged and never break primary domain operations.
 */
async function recordAuditEvent({
  workspaceId,
  actorId,
  action,
  entityType,
  entityId,
  metadata = {},
  ipAddress = '',
  dedupeKey = null,
}) {
  if (!workspaceId || !actorId || !action || !entityType || !entityId) {
    return null;
  }

  try {
    const cleanMetadata = sanitizeMeta(metadata || {});

    const doc = await AuditLog.create({
      workspaceId,
      actorId,
      action,
      entityType,
      entityId,
      metadata: cleanMetadata,
      ipAddress: String(ipAddress || '').slice(0, 64),
      dedupeKey: dedupeKey || null,
    });

    return doc.toJSON();
  } catch (err) {
    if (err.code === 11000) {
      return null;
    }
    logger.warn('Audit log persistence failed', {
      workspaceId: String(workspaceId),
      action,
      entityType,
      message: err.message,
    });
    return null;
  }
}

async function listAuditLogs(
  workspaceId,
  { page = 1, limit = 25, entityType, action, sortOrder = 'desc' }
) {
  const filter = { workspaceId };
  if (entityType) filter.entityType = entityType;
  if (action) filter.action = action;

  const pagination = buildPagination(page, limit);
  const sortDirection = sortOrder === 'asc' ? 1 : -1;

  const [logs, total] = await Promise.all([
    AuditLog.find(filter)
      .populate('actorId', 'name email avatar')
      .sort({ createdAt: sortDirection, _id: sortDirection })
      .skip(pagination.skip)
      .limit(pagination.limit)
      .lean(),
    AuditLog.countDocuments(filter),
  ]);

  const sanitized = logs.map((entry) => {
    const copy = { ...entry };
    delete copy.dedupeKey;
    delete copy.__v;
    return copy;
  });

  return {
    logs: sanitized,
    meta: buildPaginationMeta(pagination.page, pagination.limit, total),
  };
}

module.exports = {
  recordAuditEvent,
  listAuditLogs,
};
