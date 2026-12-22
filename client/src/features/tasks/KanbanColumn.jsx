import { useDroppable } from '@dnd-kit/core';
import {
  SortableContext,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { Plus } from 'lucide-react';
import { Badge, Button } from '../../components/ui';
import { cn } from '../../utils/cn';
import { KanbanTaskCard } from './KanbanTaskCard';

export function KanbanColumn({
  column,
  tasks = [],
  canCreate = false,
  canDrag = true,
  onAddTask,
  onSelectTask,
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: `column:${column.id}`,
    data: { type: 'column', status: column.id },
  });

  return (
    <div
      ref={setNodeRef}
      data-testid={`kanban-column-${column.id}`}
      className={cn(
        'flex min-h-[24rem] w-72 shrink-0 flex-col rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-3 transition-colors',
        isOver && 'border-indigo-500 bg-indigo-500/5'
      )}
    >
      <div className="mb-3 flex items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            {column.label}
          </h3>
          <Badge variant="neutral">{tasks.length}</Badge>
        </div>

        {canCreate && (
          <Button
            variant="ghost"
            size="icon"
            className="h-6 w-6"
            aria-label={`Add task to ${column.label}`}
            onClick={() => onAddTask?.(column.id)}
          >
            <Plus className="h-3.5 w-3.5" />
          </Button>
        )}
      </div>

      <SortableContext
        items={tasks.map((t) => t._id)}
        strategy={verticalListSortingStrategy}
      >
        <div className="flex flex-1 flex-col gap-2.5">
          {tasks.length === 0 ? (
            <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed border-[var(--border-subtle)] p-4 text-center text-[11px] text-[var(--text-muted)]">
              No tasks
            </div>
          ) : (
            tasks.map((task) => (
              <KanbanTaskCard
                key={task._id}
                task={task}
                canDrag={canDrag}
                onClick={onSelectTask}
              />
            ))
          )}
        </div>
      </SortableContext>
    </div>
  );
}
