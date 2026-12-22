import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Calendar, GripVertical } from 'lucide-react';
import { Avatar, Badge } from '../../components/ui';
import { cn } from '../../utils/cn';
import { formatShortDate } from '../projects/projectSchemas';

const PRIORITY_BADGE = {
  urgent: 'danger',
  high: 'warning',
  medium: 'neutral',
  low: 'neutral',
};

export function KanbanTaskCard({ task, onClick, canDrag = true }) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: task._id,
    data: { type: 'task', task },
    disabled: !canDrag,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const isOverdue =
    task.dueDate &&
    task.status !== 'done' &&
    new Date(task.dueDate) < new Date();

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        'group rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 shadow-xs transition-colors hover:border-indigo-500/50',
        isDragging && 'opacity-50 ring-2 ring-indigo-500'
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <button
          type="button"
          onClick={() => onClick?.(task._id)}
          className="flex-1 text-left text-xs font-medium text-[var(--text-primary)] hover:text-indigo-500 cursor-pointer line-clamp-2"
        >
          {task.title}
        </button>

        {canDrag && (
          <button
            type="button"
            aria-label={`Drag ${task.title}`}
            className="mt-0.5 shrink-0 rounded p-0.5 text-[var(--text-muted)] opacity-60 hover:bg-[var(--bg-subtle)] hover:opacity-100 cursor-grab active:cursor-grabbing"
            {...attributes}
            {...listeners}
          >
            <GripVertical className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        <Badge variant={PRIORITY_BADGE[task.priority] || 'neutral'}>
          {task.priority}
        </Badge>
        {Array.isArray(task.labels) &&
          task.labels.slice(0, 2).map((label) => (
            <Badge key={label} variant="info">
              {label}
            </Badge>
          ))}
      </div>

      <div className="mt-3 flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Avatar name={task.assignedTo?.name} size="xs" />
          <span className="truncate text-[11px] text-[var(--text-muted)]">
            {task.assignedTo?.name || 'Unassigned'}
          </span>
        </div>

        {task.dueDate && (
          <span
            className={cn(
              'inline-flex items-center gap-1 text-[11px] shrink-0',
              isOverdue ? 'font-medium text-rose-500' : 'text-[var(--text-muted)]'
            )}
          >
            <Calendar className="h-3 w-3" />
            {formatShortDate(task.dueDate)}
          </span>
        )}
      </div>
    </div>
  );
}
