import { useState } from 'react';
import {
  DndContext,
  PointerSensor,
  KeyboardSensor,
  closestCorners,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { Plus, Search } from 'lucide-react';
import {
  Button,
  ErrorState,
  Input,
  Select,
  Skeleton,
  useToast,
} from '../../components/ui';
import { useWorkspace } from '../../hooks/useWorkspace';
import { usePermissions } from '../../hooks/usePermissions';
import { useDebounce } from '../../hooks/useDebounce';
import { useWorkspaceMembersQuery } from '../workspaces/useWorkspaces';
import { useProjectTasksQuery, useReorderTaskMutation } from './useTasks';
import { TASK_COLUMNS, TASK_PRIORITY_OPTIONS } from './taskSchemas';
import { KanbanColumn } from './KanbanColumn';
import { TaskFormModal } from './TaskFormModal';
import { TaskDetailDrawer } from './TaskDetailDrawer';

export function KanbanBoard({ project }) {
  const toast = useToast();
  const { activeWorkspaceId } = useWorkspace();
  const { canCreateTask, isViewer } = usePermissions();

  const [search, setSearch] = useState('');
  const [priority, setPriority] = useState('');
  const [assignedTo, setAssignedTo] = useState('');
  const debouncedSearch = useDebounce(search, 300);

  const [createModalState, setCreateModalState] = useState({
    open: false,
    status: 'todo',
  });
  const [selectedTaskId, setSelectedTaskId] = useState(null);

  const membersQuery = useWorkspaceMembersQuery(activeWorkspaceId, {
    limit: 100,
  });
  const members = membersQuery.data?.members || [];

  const tasksQuery = useProjectTasksQuery(activeWorkspaceId, project._id, {
    limit: 200,
    groupBy: 'status',
    sortBy: 'position',
    sortOrder: 'asc',
    ...(debouncedSearch ? { search: debouncedSearch } : {}),
    ...(priority ? { priority } : {}),
    ...(assignedTo ? { assignedTo } : {}),
  });

  const reorderMutation = useReorderTaskMutation(
    activeWorkspaceId,
    project._id
  );

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const columns =
    tasksQuery.data?.columns ||
    Object.fromEntries(TASK_COLUMNS.map((c) => [c.id, []]));

  const findTaskLocation = (taskId) => {
    for (const col of TASK_COLUMNS) {
      const list = columns[col.id] || [];
      const index = list.findIndex((t) => t._id === taskId);
      if (index !== -1) {
        return { status: col.id, index };
      }
    }
    return null;
  };

  const handleDragEnd = async ({ active, over }) => {
    if (!over || isViewer) return;

    const taskId = String(active.id);
    const overId = String(over.id);
    const source = findTaskLocation(taskId);
    if (!source) return;

    let targetStatus;
    let targetPosition;

    if (overId.startsWith('column:')) {
      targetStatus = overId.replace('column:', '');
      const targetList = columns[targetStatus] || [];
      targetPosition =
        source.status === targetStatus
          ? Math.max(0, targetList.length - 1)
          : targetList.length;
    } else {
      const overLoc = findTaskLocation(overId);
      if (!overLoc) return;
      targetStatus = overLoc.status;
      targetPosition = overLoc.index;
    }

    if (source.status === targetStatus && source.index === targetPosition) {
      return;
    }

    try {
      await reorderMutation.mutateAsync({
        taskId,
        targetStatus,
        targetPosition,
      });
    } catch (err) {
      toast.error(err?.message || 'Could not move task. Changes reverted.');
    }
  };

  return (
    <div className="space-y-4 text-left">
      {/* Board Header & Filters */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="grid flex-1 grid-cols-1 gap-2.5 sm:grid-cols-3 lg:max-w-2xl">
          <Input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search tasks..."
            aria-label="Search tasks"
            leftIcon={<Search className="h-3.5 w-3.5" />}
          />

          <Select
            aria-label="Filter tasks by priority"
            value={priority}
            onChange={(e) => setPriority(e.target.value)}
            options={[
              { value: '', label: 'All priorities' },
              ...TASK_PRIORITY_OPTIONS,
            ]}
          />

          <Select
            aria-label="Filter tasks by assignee"
            value={assignedTo}
            onChange={(e) => setAssignedTo(e.target.value)}
            options={[
              { value: '', label: 'All assignees' },
              ...members.map((m) => ({
                value: m.user?._id,
                label: m.user?.name,
              })),
            ]}
          />
        </div>

        {canCreateTask && (
          <Button
            size="sm"
            onClick={() => setCreateModalState({ open: true, status: 'todo' })}
          >
            <Plus className="h-4 w-4" />
            New Task
          </Button>
        )}
      </div>

      {/* Kanban Columns */}
      {tasksQuery.isLoading ? (
        <div className="flex gap-4 overflow-x-auto pb-2">
          {TASK_COLUMNS.map((col) => (
            <Skeleton key={col.id} className="h-80 w-72 shrink-0" />
          ))}
        </div>
      ) : tasksQuery.isError ? (
        <ErrorState
          title="Unable to load task board"
          message={tasksQuery.error?.message || 'Failed to load tasks.'}
          onRetry={tasksQuery.refetch}
        />
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragEnd={handleDragEnd}
        >
          <div className="flex gap-4 overflow-x-auto pb-4">
            {TASK_COLUMNS.map((column) => (
              <KanbanColumn
                key={column.id}
                column={column}
                tasks={columns[column.id] || []}
                canCreate={canCreateTask}
                canDrag={!isViewer}
                onAddTask={(status) =>
                  setCreateModalState({ open: true, status })
                }
                onSelectTask={setSelectedTaskId}
              />
            ))}
          </div>
        </DndContext>
      )}

      <TaskFormModal
        open={createModalState.open}
        onClose={() => setCreateModalState({ open: false, status: 'todo' })}
        projectId={project._id}
        defaultStatus={createModalState.status}
      />

      <TaskDetailDrawer
        taskId={selectedTaskId}
        projectOwnerId={project.ownerId?._id || project.ownerId}
        onClose={() => setSelectedTaskId(null)}
      />
    </div>
  );
}
