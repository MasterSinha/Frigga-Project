const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/apiResponse');
const auditService = require('../services/audit.service');

const listAuditLogs = asyncHandler(async (req, res) => {
  const { logs, meta } = await auditService.listAuditLogs(
    req.workspaceId,
    req.validatedQuery
  );

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Audit logs retrieved successfully',
    data: { logs },
    meta,
  });
});

module.exports = { listAuditLogs };
