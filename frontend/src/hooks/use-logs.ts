'use client';

import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api-client';
import type { PaginatedResponse, TaskLog, TaskLogStatus } from '@/types';

export interface LogsFilterParams {
  page?: number;
  limit?: number;
  taskId?: string;
  status?: TaskLogStatus | '';
  from?: string;
  to?: string;
}

export function useLogs(params: LogsFilterParams) {
  const sp = new URLSearchParams();
  if (params.page) sp.set('page', String(params.page));
  if (params.limit) sp.set('limit', String(params.limit));
  if (params.taskId) sp.set('taskId', params.taskId);
  if (params.status) sp.set('status', params.status);
  if (params.from) sp.set('from', new Date(params.from).toISOString());
  if (params.to) sp.set('to', new Date(params.to).toISOString());
  const qs = sp.toString();

  return useQuery({
    queryKey: ['logs', 'global', params],
    queryFn: () => apiFetch<PaginatedResponse<TaskLog>>(`/logs${qs ? `?${qs}` : ''}`),
    refetchInterval: 15_000,
  });
}

export function useTaskLogs(
  taskId: string,
  params: { page?: number; limit?: number; status?: TaskLogStatus | '' },
) {
  const sp = new URLSearchParams();
  if (params.page) sp.set('page', String(params.page));
  if (params.limit) sp.set('limit', String(params.limit));
  if (params.status) sp.set('status', params.status);
  const qs = sp.toString();

  return useQuery({
    queryKey: ['logs', 'task', taskId, params],
    queryFn: () =>
      apiFetch<PaginatedResponse<TaskLog>>(`/tasks/${taskId}/logs${qs ? `?${qs}` : ''}`),
    enabled: Boolean(taskId),
    refetchInterval: 10_000,
  });
}
