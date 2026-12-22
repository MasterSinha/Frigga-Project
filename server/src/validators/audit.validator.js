const { z } = require('zod');
const { AUDIT_ENTITY_TYPES } = require('../models/AuditLog');

const objectIdRegex = /^[a-f\d]{24}$/i;

const listAuditLogsSchema = {
  params: z.object({
    workspaceId: z.string().regex(objectIdRegex, 'Invalid workspace ID'),
  }),
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(25),
    entityType: z.enum(AUDIT_ENTITY_TYPES).optional(),
    action: z.string().trim().min(1).max(80).optional(),
    sortOrder: z.enum(['asc', 'desc']).optional().default('desc'),
  }),
};

module.exports = { listAuditLogsSchema };
