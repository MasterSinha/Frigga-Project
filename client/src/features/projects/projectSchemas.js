import { z } from 'zod';

export const PROJECT_STATUS_OPTIONS = [
  { value: 'planning', label: 'Planning' },
  { value: 'active', label: 'Active' },
  { value: 'on_hold', label: 'On Hold' },
  { value: 'completed', label: 'Completed' },
  { value: 'archived', label: 'Archived' },
];

export const PROJECT_PRIORITY_OPTIONS = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
  { value: 'urgent', label: 'Urgent' },
];

export const PROJECT_STATUS_BADGE = {
  planning: 'info',
  active: 'accent',
  on_hold: 'warning',
  completed: 'success',
  archived: 'neutral',
};

export const PROJECT_PRIORITY_BADGE = {
  urgent: 'danger',
  high: 'warning',
  medium: 'neutral',
  low: 'neutral',
};

export function formatShortDate(value) {
  if (!value) return 'No date';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return 'No date';
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export const projectFormSchema = z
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
    status: z
      .enum(['planning', 'active', 'on_hold', 'completed', 'archived'])
      .default('active'),
    priority: z.enum(['low', 'medium', 'high', 'urgent']).default('medium'),
    startDate: z.string().optional().default(''),
    dueDate: z.string().optional().default(''),
  })
  .refine(
    (data) => {
      if (data.startDate && data.dueDate) {
        return new Date(data.dueDate) >= new Date(data.startDate);
      }
      return true;
    },
    {
      message: 'Due date must be on or after start date',
      path: ['dueDate'],
    }
  );
