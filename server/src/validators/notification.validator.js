const { z } = require('zod');

const objectIdRegex = /^[a-f\d]{24}$/i;
const objectIdSchema = z.string().regex(objectIdRegex, 'Invalid identifier');

const listNotificationsSchema = {
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    unreadOnly: z
      .enum(['true', 'false'])
      .optional()
      .transform((v) => v === 'true'),
    workspaceId: objectIdSchema.optional(),
  }),
};

const notificationIdParamSchema = {
  params: z.object({
    notificationId: objectIdSchema,
  }),
};

const readAllNotificationsSchema = {
  body: z
    .object({
      workspaceId: objectIdSchema.optional(),
    })
    .strict()
    .optional()
    .default({}),
};

module.exports = {
  listNotificationsSchema,
  notificationIdParamSchema,
  readAllNotificationsSchema,
};
