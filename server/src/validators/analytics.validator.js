const { z } = require('zod');

const objectIdRegex = /^[a-f\d]{24}$/i;

const analyticsSchema = {
  params: z.object({
    workspaceId: z.string().regex(objectIdRegex, 'Invalid workspace ID'),
  }),
};

module.exports = { analyticsSchema };
