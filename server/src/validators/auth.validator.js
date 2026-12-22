const { z } = require('zod');

const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password must not exceed 128 characters')
  .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
  .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
  .regex(/[0-9]/, 'Password must contain at least one number');

const registerSchema = {
  body: z
    .object({
      name: z
        .string()
        .trim()
        .min(2, 'Name must be at least 2 characters')
        .max(80, 'Name must not exceed 80 characters'),
      email: z
        .string()
        .trim()
        .email('Invalid email address')
        .max(254, 'Email must not exceed 254 characters')
        .transform((val) => val.toLowerCase()),
      password: passwordSchema,
    })
    .strict(),
};

const loginSchema = {
  body: z
    .object({
      email: z
        .string()
        .trim()
        .email('Invalid email address')
        .transform((val) => val.toLowerCase()),
      password: z.string().min(1, 'Password is required').max(128),
    })
    .strict(),
};

const objectIdRegex = /^[a-f\d]{24}$/i;

const sessionIdParamSchema = {
  params: z.object({
    sessionId: z.string().regex(objectIdRegex, 'Invalid session ID'),
  }),
};

module.exports = { registerSchema, loginSchema, sessionIdParamSchema };
