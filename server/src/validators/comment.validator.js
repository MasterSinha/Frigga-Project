const { z } = require('zod');

const objectIdRegex = /^[a-f\d]{24}$/i;
const objectIdSchema = z.string().regex(objectIdRegex, 'Invalid identifier');

const taskCommentParams = z.object({
  workspaceId: objectIdSchema,
  taskId: objectIdSchema,
});

const commentIdParams = z.object({
  workspaceId: objectIdSchema,
  taskId: objectIdSchema,
  commentId: objectIdSchema,
});

const bodySchema = z
  .object({
    body: z
      .string()
      .trim()
      .min(1, 'Comment cannot be empty')
      .max(3000, 'Comment must not exceed 3000 characters'),
  })
  .strict();

const listCommentsSchema = {
  params: taskCommentParams,
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(50),
  }),
};

const createCommentSchema = {
  params: taskCommentParams,
  body: z
    .object({
      body: z
        .string()
        .trim()
        .min(1, 'Comment cannot be empty')
        .max(3000, 'Comment must not exceed 3000 characters'),
      mentions: z.array(objectIdSchema).max(50).optional().default([]),
    })
    .strict(),
};

const updateCommentSchema = {
  params: commentIdParams,
  body: bodySchema,
};

const deleteCommentSchema = {
  params: commentIdParams,
};

module.exports = {
  listCommentsSchema,
  createCommentSchema,
  updateCommentSchema,
  deleteCommentSchema,
};
