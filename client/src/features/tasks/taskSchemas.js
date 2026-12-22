import { z } from 'zod';

export const TASK_COLUMNS = [
  { id: 'backlog', label: 'Backlog' },
  { id: 'todo', label: 'To Do' },
  { id: 'in_progress', label: 'In Progress' },
  { id: 'review', label: 'Review' },
  { id: 'done', label: 'Done' },
];

export const TASK_STATUS_OPTIONS = TASK_COLUMNS.map((c) => ({
  value: c.id,
  label: c.label,
}));

export const TASK_PRIORITY_OPTIONS = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
  { value: 'urgent', label: 'Urgent' },
];

export const taskFormSchema = z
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
    status: z
      .enum(['backlog', 'todo', 'in_progress', 'review', 'done'])
      .default('todo'),
    priority: z.enum(['low', 'medium', 'high', 'urgent']).default('medium'),
    assignedTo: z.string().optional().default(''),
    startDate: z.string().optional().default(''),
    dueDate: z.string().optional().default(''),
    labelsText: z.string().optional().default(''),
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
