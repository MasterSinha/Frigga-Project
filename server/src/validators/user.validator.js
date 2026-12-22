const { z } = require('zod');

const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password must not exceed 128 characters')
  .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
  .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
  .regex(/[0-9]/, 'Password must contain at least one number');

const updateProfileSchema = {
  body: z
    .object({
      name: z
        .string()
        .trim()
        .min(2, 'Name must be at least 2 characters')
        .max(80, 'Name must not exceed 80 characters')
        .optional(),
      jobTitle: z
        .string()
        .trim()
        .max(80, 'Job title must not exceed 80 characters')
        .optional(),
      preferences: z
        .object({
          theme: z.enum(['light', 'dark', 'system']).optional(),
          emailNotifications: z.boolean().optional(),
        })
        .strict()
        .optional(),
    })
    .strict()
    .refine((data) => Object.keys(data).length > 0, {
      message: 'At least one field must be provided for update',
    }),
};

const changePasswordSchema = {
  body: z
    .object({
      currentPassword: z.string().min(1, 'Current password is required').max(128),
      newPassword: passwordSchema,
    })
    .strict()
    .refine((data) => data.currentPassword !== data.newPassword, {
      message: 'New password must be different from current password',
      path: ['newPassword'],
    }),
};

module.exports = { updateProfileSchema, changePasswordSchema };
