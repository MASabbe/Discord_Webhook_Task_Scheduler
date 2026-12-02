'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ApiClientError, apiFetch } from '@/lib/api-client';
import type { DiscordWebhookPayload, PaginatedResponse, Task, TaskStatus } from '@/types';

export interface TasksFilterParams {
  page?: number;
  limit?: number;
  status?: TaskStatus | '';
  lastRunStatus?: 'success' | 'failed' | 'never' | '';
  search?: string;
}

export interface CreateTaskPayload {
  name: string;
  description?: string | null;
  schedule: string;
  timezone: string;
  webhookUrl: string;
  payload: DiscordWebhookPayload;
  maxRetry: number;
  retryDelaySeconds: number;
  status: TaskStatus;
}

export interface UpdateTaskPayload {
  name?: string;
  description?: string | null;
  schedule?: string;
  timezone?: string;
  webhookUrl?: string;
  payload?: DiscordWebhookPayload;
  maxRetry?: number;
  retryDelaySeconds?: number;
  status?: TaskStatus;
}

function buildTasksQueryString(params: TasksFilterParams): string {
  const sp = new URLSearchParams();
  if (params.page) sp.set('page', String(params.page));
  if (params.limit) sp.set('limit', String(params.limit));
  if (params.status) sp.set('status', params.status);
  if (params.lastRunStatus) sp.set('lastRunStatus', params.lastRunStatus);
  if (params.search?.trim()) sp.set('search', params.search.trim());
  const qs = sp.toString();
  return qs ? `?${qs}` : '';
}

export function useTasks(params: TasksFilterParams) {
  return useQuery({
    queryKey: ['tasks', params],
    queryFn: () => apiFetch<PaginatedResponse<Task>>(`/tasks${buildTasksQueryString(params)}`),
  });
}

export function useTask(id: string) {
  return useQuery({
    queryKey: ['tasks', id],
    queryFn: () => apiFetch<Task>(`/tasks/${id}`),
    enabled: Boolean(id),
  });
}

function showMutationError(error: unknown, fallback: string) {
  if (error instanceof ApiClientError) {
    const detail = error.details?.length ? ` (${error.details[0]})` : '';
    toast.error(`${error.message}${detail}`);
    return;
  }
  toast.error(fallback);
}

export function useCreateTask() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateTaskPayload) =>
      apiFetch<Task>('/tasks', { method: 'POST', body: payload }),
    onSuccess: (task) => {
      toast.success(`Task "${task.name}" created`);
      void queryClient.invalidateQueries({ queryKey: ['tasks'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => showMutationError(err, 'Failed to create task'),
  });
}

export function useUpdateTask(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: UpdateTaskPayload) =>
      apiFetch<Task>(`/tasks/${id}`, { method: 'PATCH', body: payload }),
    onSuccess: (task) => {
      toast.success(`Task "${task.name}" updated`);
      void queryClient.invalidateQueries({ queryKey: ['tasks'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => showMutationError(err, 'Failed to update task'),
  });
}

export function useDeleteTask() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiFetch<void>(`/tasks/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('Task deleted');
      void queryClient.invalidateQueries({ queryKey: ['tasks'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['logs'] });
    },
    onError: (err) => showMutationError(err, 'Failed to delete task'),
  });
}

export function usePauseTask() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiFetch<Task>(`/tasks/${id}/pause`, { method: 'POST' }),
    onSuccess: (task) => {
      toast.success(`Task "${task.name}" paused`);
      void queryClient.invalidateQueries({ queryKey: ['tasks'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => showMutationError(err, 'Failed to pause task'),
  });
}

export function useResumeTask() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiFetch<Task>(`/tasks/${id}/resume`, { method: 'POST' }),
    onSuccess: (task) => {
      toast.success(`Task "${task.name}" resumed`);
      void queryClient.invalidateQueries({ queryKey: ['tasks'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => showMutationError(err, 'Failed to resume task'),
  });
}

export function useRunTask() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiFetch<{ message: string; taskId: string }>(`/tasks/${id}/run`, { method: 'POST' }),
    onSuccess: () => {
      toast.success('Task queued for immediate execution');
      setTimeout(() => {
        void queryClient.invalidateQueries({ queryKey: ['tasks'] });
        void queryClient.invalidateQueries({ queryKey: ['logs'] });
        void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      }, 1500);
    },
    onError: (err) => showMutationError(err, 'Failed to trigger task execution'),
  });
}
