const { z } = require('zod');
const { PROJECT_STATUSES, PROJECT_PRIORITIES } = require('../models/Project');

const objectIdRegex = /^[a-f\d]{24}$/i;
const objectIdSchema = z.string().regex(objectIdRegex, 'Invalid identifier');

const workspaceIdParam = z.object({
  workspaceId: objectIdSchema,
});

const projectParams = z.object({
  workspaceId: objectIdSchema,
  projectId: objectIdSchema,
});

const optionalDateSchema = z
  .union([z.coerce.date(), z.null()])
  .optional();

const createProjectSchema = {
  params: workspaceIdParam,
  body: z
    .object({
      name: z
        .string()
        .trim()
        .min(2, 'Project name must be at least 2 characters')
        .max(120, 'Project name must not exceed 120 characters'),
      description: z
        .string()
        .trim()
        .max(2000, 'Description must not exceed 2000 characters')
        .optional()
        .default(''),
      ownerId: objectIdSchema.optional(),
      members: z.array(objectIdSchema).max(100).optional().default([]),
      status: z.enum(PROJECT_STATUSES).optional().default('active'),
      priority: z.enum(PROJECT_PRIORITIES).optional().default('medium'),
      startDate: optionalDateSchema,
      dueDate: optionalDateSchema,
    })
    .strict()
    .refine(
      (data) => {
        if (data.startDate && data.dueDate) {
          return data.dueDate >= data.startDate;
        }
        return true;
      },
      {
        message: 'Due date must be on or after start date',
        path: ['dueDate'],
      }
    ),
};

const updateProjectSchema = {
  params: projectParams,
  body: z
    .object({
      name: z
        .string()
        .trim()
        .min(2, 'Project name must be at least 2 characters')
        .max(120, 'Project name must not exceed 120 characters')
        .optional(),
      description: z
        .string()
        .trim()
        .max(2000, 'Description must not exceed 2000 characters')
        .optional(),
      ownerId: objectIdSchema.optional(),
      members: z.array(objectIdSchema).max(100).optional(),
      status: z.enum(PROJECT_STATUSES).optional(),
      priority: z.enum(PROJECT_PRIORITIES).optional(),
      startDate: optionalDateSchema,
      dueDate: optionalDateSchema,
    })
    .strict()
    .refine((data) => Object.keys(data).length > 0, {
      message: 'At least one field must be provided for update',
    })
    .refine(
      (data) => {
        if (data.startDate && data.dueDate) {
          return data.dueDate >= data.startDate;
        }
        return true;
      },
      {
        message: 'Due date must be on or after start date',
        path: ['dueDate'],
      }
    ),
};

const listProjectsSchema = {
  params: workspaceIdParam,
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    search: z.string().trim().max(100).optional(),
    status: z.enum(PROJECT_STATUSES).optional(),
    priority: z.enum(PROJECT_PRIORITIES).optional(),
    ownerId: objectIdSchema.optional(),
    sortBy: z
      .enum(['createdAt', 'dueDate', 'priority', 'name', 'updatedAt'])
      .optional()
      .default('createdAt'),
    sortOrder: z.enum(['asc', 'desc']).optional().default('desc'),
  }),
};

const projectIdOnlySchema = {
  params: projectParams,
};

module.exports = {
  createProjectSchema,
  updateProjectSchema,
  listProjectsSchema,
  projectIdOnlySchema,
};
