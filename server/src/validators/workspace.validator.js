const { z } = require('zod');

const objectIdRegex = /^[a-f\d]{24}$/i;

const workspaceIdParam = z.object({
  workspaceId: z.string().regex(objectIdRegex, 'Invalid workspace ID'),
});

const workspaceMemberParams = z.object({
  workspaceId: z.string().regex(objectIdRegex, 'Invalid workspace ID'),
  memberId: z.string().regex(objectIdRegex, 'Invalid member ID'),
});

const createWorkspaceSchema = {
  body: z
    .object({
      name: z
        .string()
        .trim()
        .min(2, 'Workspace name must be at least 2 characters')
        .max(80, 'Workspace name must not exceed 80 characters'),
      description: z
        .string()
        .trim()
        .max(500, 'Description must not exceed 500 characters')
        .optional()
        .default(''),
    })
    .strict(),
};

const updateWorkspaceSchema = {
  params: workspaceIdParam,
  body: z
    .object({
      name: z
        .string()
        .trim()
        .min(2, 'Workspace name must be at least 2 characters')
        .max(80, 'Workspace name must not exceed 80 characters')
        .optional(),
      description: z
        .string()
        .trim()
        .max(500, 'Description must not exceed 500 characters')
        .optional(),
    })
    .strict()
    .refine((data) => Object.keys(data).length > 0, {
      message: 'At least one field must be provided for update',
    }),
};

const workspaceIdOnlySchema = {
  params: workspaceIdParam,
};

const listMembersSchema = {
  params: workspaceIdParam,
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    search: z.string().trim().max(100).optional(),
    role: z.enum(['owner', 'admin', 'member', 'viewer']).optional(),
  }),
};

const addMemberSchema = {
  params: workspaceIdParam,
  body: z
    .object({
      email: z
        .string()
        .trim()
        .email('Invalid email address')
        .transform((val) => val.toLowerCase()),
      role: z.enum(['admin', 'member', 'viewer']).default('member'),
    })
    .strict(),
};

const updateMemberRoleSchema = {
  params: workspaceMemberParams,
  body: z
    .object({
      role: z.enum(['owner', 'admin', 'member', 'viewer']),
    })
    .strict(),
};

const memberIdOnlySchema = {
  params: workspaceMemberParams,
};

module.exports = {
  workspaceIdOnlySchema,
  createWorkspaceSchema,
  updateWorkspaceSchema,
  listMembersSchema,
  addMemberSchema,
  updateMemberRoleSchema,
  memberIdOnlySchema,
};
