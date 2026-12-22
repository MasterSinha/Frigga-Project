import { useRef } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '../../api/queryKeys';
import {
  createTaskApi,
  deleteTaskApi,
  getTaskApi,
  listProjectTasksApi,
  listWorkspaceTasksApi,
  reorderTaskApi,
  updateTaskApi,
} from '../../api/task.api';
import { TASK_COLUMNS } from './taskSchemas';

export function useProjectTasksQuery(workspaceId, projectId, params = {}) {
  return useQuery({
    queryKey: queryKeys.tasks.projectList(workspaceId, projectId, params),
    queryFn: () => listProjectTasksApi(workspaceId, projectId, params),
    enabled: Boolean(workspaceId && projectId),
  });
}

export function useWorkspaceTasksQuery(workspaceId, params = {}) {
  return useQuery({
    queryKey: queryKeys.tasks.workspaceList(workspaceId, params),
    queryFn: () => listWorkspaceTasksApi(workspaceId, params),
    enabled: Boolean(workspaceId),
  });
}

export function useTaskDetailQuery(workspaceId, taskId) {
  return useQuery({
    queryKey: queryKeys.tasks.detail(workspaceId, taskId),
    queryFn: () => getTaskApi(workspaceId, taskId),
    enabled: Boolean(workspaceId && taskId),
  });
}

function invalidateTaskAndProjectCaches(queryClient, workspaceId, projectId) {
  if (projectId) {
    queryClient.invalidateQueries({
      queryKey: queryKeys.tasks.projectAll(workspaceId, projectId),
    });
    queryClient.invalidateQueries({
      queryKey: queryKeys.projects.detail(workspaceId, projectId),
    });
  }
  queryClient.invalidateQueries({
    queryKey: queryKeys.tasks.workspaceAll(workspaceId),
  });
  queryClient.invalidateQueries({
    queryKey: queryKeys.projects.all(workspaceId),
  });
}

export function useCreateTaskMutation(workspaceId, projectId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload) => createTaskApi(workspaceId, projectId, payload),
    onSuccess: () => {
      invalidateTaskAndProjectCaches(queryClient, workspaceId, projectId);
    },
  });
}

export function useUpdateTaskMutation(workspaceId, projectId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ taskId, payload }) =>
      updateTaskApi(workspaceId, taskId, payload),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.tasks.detail(workspaceId, variables.taskId),
      });
      invalidateTaskAndProjectCaches(queryClient, workspaceId, projectId);
    },
  });
}

export function useDeleteTaskMutation(workspaceId, projectId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (taskId) => deleteTaskApi(workspaceId, taskId),
    onSuccess: (_data, taskId) => {
      queryClient.removeQueries({
        queryKey: queryKeys.tasks.detail(workspaceId, taskId),
      });
      invalidateTaskAndProjectCaches(queryClient, workspaceId, projectId);
    },
  });
}

/**
 * Optimistically moves/reorders a task in cached Kanban columns,
 * serializes rapid sequential mutations to avoid backend races,
 * and rolls back to the snapshot if the API request fails.
 */
export function useReorderTaskMutation(workspaceId, projectId) {
  const queryClient = useQueryClient();
  const queueRef = useRef(Promise.resolve());

  return useMutation({
    mutationFn: (payload) => {
      const next = queueRef.current.then(
        () => reorderTaskApi(workspaceId, projectId, payload),
        () => reorderTaskApi(workspaceId, projectId, payload)
      );
      queueRef.current = next.catch(() => {});
      return next;
    },
    onMutate: async ({ taskId, targetStatus, targetPosition }) => {
      const projectTasksKey = queryKeys.tasks.projectAll(workspaceId, projectId);
      await queryClient.cancelQueries({ queryKey: projectTasksKey });

      const previousQueries = queryClient.getQueriesData({
        queryKey: projectTasksKey,
      });

      queryClient.setQueriesData({ queryKey: projectTasksKey }, (oldData) => {
        if (!oldData?.columns) return oldData;

        const nextColumns = {};
        let movedTask = null;

        for (const col of TASK_COLUMNS) {
          const list = [...(oldData.columns[col.id] || [])];
          const idx = list.findIndex((t) => t._id === taskId);
          if (idx !== -1) {
            [movedTask] = list.splice(idx, 1);
          }
          nextColumns[col.id] = list;
        }

        if (!movedTask) return oldData;

        const updatedTask = {
          ...movedTask,
          status: targetStatus,
          completedAt:
            targetStatus === 'done'
              ? movedTask.completedAt || new Date().toISOString()
              : null,
        };

        const targetList = [...(nextColumns[targetStatus] || [])];
        const clamped = Math.max(0, Math.min(targetPosition, targetList.length));
        targetList.splice(clamped, 0, updatedTask);
        nextColumns[targetStatus] = targetList.map((t, i) => ({
          ...t,
          position: i,
        }));

        const nextTasks = TASK_COLUMNS.flatMap((c) => nextColumns[c.id] || []);
        return { ...oldData, columns: nextColumns, tasks: nextTasks };
      });

      return { previousQueries };
    },
    onError: (_err, _variables, context) => {
      if (context?.previousQueries) {
        for (const [key, data] of context.previousQueries) {
          queryClient.setQueryData(key, data);
        }
      }
    },
    onSettled: () => {
      invalidateTaskAndProjectCaches(queryClient, workspaceId, projectId);
    },
  });
}
