const { z } = require('zod');
const { TASK_STATUSES, TASK_PRIORITIES } = require('../models/Task');

const objectIdRegex = /^[a-f\d]{24}$/i;
const objectIdSchema = z.string().regex(objectIdRegex, 'Invalid identifier');

const workspaceIdParam = z.object({
  workspaceId: objectIdSchema,
});

const projectTaskParams = z.object({
  workspaceId: objectIdSchema,
  projectId: objectIdSchema,
});

const taskIdParams = z.object({
  workspaceId: objectIdSchema,
  taskId: objectIdSchema,
});

const optionalDateSchema = z.union([z.coerce.date(), z.null()]).optional();

const createTaskSchema = {
  params: projectTaskParams,
  body: z
    .object({
      title: z
        .string()
        .trim()
        .min(2, 'Task title must be at least 2 characters')
        .max(200, 'Task title must not exceed 200 characters'),
      description: z
        .string()
        .trim()
        .max(5000, 'Description must not exceed 5000 characters')
        .optional()
        .default(''),
      assignedTo: z.union([objectIdSchema, z.null()]).optional().default(null),
      status: z.enum(TASK_STATUSES).optional().default('todo'),
      priority: z.enum(TASK_PRIORITIES).optional().default('medium'),
      startDate: optionalDateSchema,
      dueDate: optionalDateSchema,
      labels: z.array(z.string().trim().min(1).max(30)).max(20).optional().default([]),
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

const updateTaskSchema = {
  params: taskIdParams,
  body: z
    .object({
      title: z
        .string()
        .trim()
        .min(2, 'Task title must be at least 2 characters')
        .max(200, 'Task title must not exceed 200 characters')
        .optional(),
      description: z
        .string()
        .trim()
        .max(5000, 'Description must not exceed 5000 characters')
        .optional(),
      assignedTo: z.union([objectIdSchema, z.null()]).optional(),
      status: z.enum(TASK_STATUSES).optional(),
      priority: z.enum(TASK_PRIORITIES).optional(),
      startDate: optionalDateSchema,
      dueDate: optionalDateSchema,
      labels: z.array(z.string().trim().min(1).max(30)).max(20).optional(),
      position: z.number().int().min(0).optional(),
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

const reorderTaskSchema = {
  params: projectTaskParams,
  body: z
    .object({
      taskId: objectIdSchema,
      targetStatus: z.enum(TASK_STATUSES),
      targetPosition: z.number().int().min(0),
    })
    .strict(),
};

const listTasksQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(200).default(20),
  projectId: objectIdSchema.optional(),
  status: z.enum(TASK_STATUSES).optional(),
  priority: z.enum(TASK_PRIORITIES).optional(),
  assignedTo: objectIdSchema.optional(),
  overdue: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => (v === undefined ? undefined : v === 'true')),
  dueBefore: z.coerce.date().optional(),
  dueAfter: z.coerce.date().optional(),
  search: z.string().trim().max(100).optional(),
  groupBy: z.enum(['status']).optional(),
  sortBy: z
    .enum(['createdAt', 'dueDate', 'priority', 'position', 'updatedAt', 'title'])
    .optional()
    .default('position'),
  sortOrder: z.enum(['asc', 'desc']).optional().default('asc'),
});

const listProjectTasksSchema = {
  params: projectTaskParams,
  query: listTasksQuerySchema,
};

const listWorkspaceTasksSchema = {
  params: workspaceIdParam,
  query: listTasksQuerySchema,
};

const taskIdOnlySchema = {
  params: taskIdParams,
};

module.exports = {
  createTaskSchema,
  updateTaskSchema,
  reorderTaskSchema,
  listProjectTasksSchema,
  listWorkspaceTasksSchema,
  taskIdOnlySchema,
};
