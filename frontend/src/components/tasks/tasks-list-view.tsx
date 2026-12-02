'use client';

import {
  AlertCircle,
  Clock,
  ExternalLink,
  ListTodo,
  Pause,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Zap,
} from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Pagination } from '@/components/ui/pagination';
import { Skeleton } from '@/components/ui/skeleton';
import { LastRunBadge, TaskStatusBadge } from '@/components/ui/status-badge';
import {
  useDeleteTask,
  usePauseTask,
  useResumeTask,
  useRunTask,
  useTasks,
} from '@/hooks/use-tasks';
import { describeCron, formatDateTime, formatRelativeTime } from '@/lib/formatters';
import type { Task, TaskStatus } from '@/types';

export function TasksListView() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<TaskStatus | ''>('');
  const [lastRunFilter, setLastRunFilter] = useState<'success' | 'failed' | 'never' | ''>('');
  const [taskToDelete, setTaskToDelete] = useState<Task | null>(null);

  const { data, isLoading, isError, error, refetch } = useTasks({
    page,
    limit: 12,
    status: statusFilter,
    lastRunStatus: lastRunFilter,
    search,
  });

  const pauseMutation = usePauseTask();
  const resumeMutation = useResumeTask();
  const runMutation = useRunTask();
  const deleteMutation = useDeleteTask();

  function handleConfirmDelete() {
    if (!taskToDelete) return;
    deleteMutation.mutate(taskToDelete.id, {
      onSuccess: () => setTaskToDelete(null),
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Scheduled Tasks</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Create, pause, trigger, and inspect your Discord webhook schedules.
          </p>
        </div>
        <Link
          href="/tasks/new"
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700"
        >
          <Plus className="h-4 w-4" />
          New Task
        </Link>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative sm:col-span-2">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by task name or description..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2 pr-3.5 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
          />
        </div>

        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value as TaskStatus | '');
            setPage(1);
          }}
          className="rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:bg-white focus:outline-none"
        >
          <option value="">All statuses</option>
          <option value="active">Active</option>
          <option value="paused">Paused</option>
        </select>

        <select
          aria-label="Filter by last run result"
          value={lastRunFilter}
          onChange={(e) => {
            setLastRunFilter(e.target.value as 'success' | 'failed' | 'never' | '');
            setPage(1);
          }}
          className="rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:bg-white focus:outline-none"
        >
          <option value="">All last-run results</option>
          <option value="success">Last run: Success</option>
          <option value="failed">Last run: Failed</option>
          <option value="never">Never run</option>
        </select>
      </div>

      {/* Content */}
      {isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-20" />
          <Skeleton className="h-20" />
          <Skeleton className="h-20" />
        </div>
      ) : isError || !data ? (
        <div className="rounded-2xl border border-rose-200 bg-white p-8 text-center">
          <AlertCircle className="mx-auto h-9 w-9 text-rose-500" />
          <p className="mt-2 text-sm font-semibold text-slate-900">Failed to load tasks</p>
          <p className="mt-1 text-xs text-slate-500">
            {error instanceof Error ? error.message : 'Please try again.'}
          </p>
          <button
            type="button"
            onClick={() => void refetch()}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry
          </button>
        </div>
      ) : data.data.length === 0 ? (
        <EmptyState
          icon={<ListTodo className="h-6 w-6" />}
          title="No scheduled tasks found"
          description={
            search || statusFilter || lastRunFilter
              ? 'Try clearing or adjusting your active search and status filters.'
              : 'Create your first scheduled Discord webhook task to start delivering automated messages.'
          }
          action={
            <Link
              href="/tasks/new"
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              <Plus className="h-4 w-4" />
              Create Task
            </Link>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
          {/* Desktop Table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50/70 text-xs font-semibold text-slate-500 uppercase">
                <tr>
                  <th className="px-5 py-3.5">Task</th>
                  <th className="px-5 py-3.5">Schedule</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5">Last Run</th>
                  <th className="px-5 py-3.5">Next Run</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.data.map((task) => {
                  const cronInfo = describeCron(task.schedule);
                  return (
                    <tr key={task.id} className="transition hover:bg-slate-50/70">
                      <td className="max-w-xs px-5 py-4">
                        <Link
                          href={`/tasks/${task.id}`}
                          className="font-semibold text-slate-900 hover:text-indigo-600"
                        >
                          {task.name}
                        </Link>
                        {task.description && (
                          <p className="mt-0.5 truncate text-xs text-slate-500">
                            {task.description}
                          </p>
                        )}
                      </td>
                      <td className="px-5 py-4">
                        <code className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-800">
                          {task.schedule}
                        </code>
                        <p className="mt-1 text-xs text-slate-500">
                          {cronInfo.text} ({task.timezone})
                        </p>
                      </td>
                      <td className="px-5 py-4">
                        <TaskStatusBadge status={task.status} lastRunStatus={task.lastRunStatus} />
                      </td>
                      <td className="px-5 py-4">
                        <LastRunBadge lastRunStatus={task.lastRunStatus} />
                        <p className="mt-1 text-xs text-slate-500">
                          {formatRelativeTime(task.lastRunAt)}
                        </p>
                      </td>
                      <td className="px-5 py-4 text-xs text-slate-600">
                        {task.status === 'active' ? formatDateTime(task.nextRunAt) : 'Paused'}
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => runMutation.mutate(task.id)}
                            disabled={task.status === 'paused' || runMutation.isPending}
                            title={
                              task.status === 'paused' ? 'Resume task before running' : 'Run now'
                            }
                            aria-label={`Run ${task.name} now`}
                            className="rounded-lg p-2 text-indigo-600 hover:bg-indigo-50 disabled:cursor-not-allowed disabled:opacity-35"
                          >
                            <Zap className="h-4 w-4" />
                          </button>

                          {task.status === 'active' ? (
                            <button
                              type="button"
                              onClick={() => pauseMutation.mutate(task.id)}
                              disabled={pauseMutation.isPending}
                              title="Pause task"
                              aria-label={`Pause ${task.name}`}
                              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100"
                            >
                              <Pause className="h-4 w-4" />
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => resumeMutation.mutate(task.id)}
                              disabled={resumeMutation.isPending}
                              title="Resume task"
                              aria-label={`Resume ${task.name}`}
                              className="rounded-lg p-2 text-emerald-600 hover:bg-emerald-50"
                            >
                              <Play className="h-4 w-4" />
                            </button>
                          )}

                          <Link
                            href={`/tasks/${task.id}/edit`}
                            title="Edit task"
                            aria-label={`Edit ${task.name}`}
                            className="rounded-lg p-2 text-slate-600 hover:bg-slate-100"
                          >
                            <Pencil className="h-4 w-4" />
                          </Link>

                          <Link
                            href={`/tasks/${task.id}`}
                            title="View detail & logs"
                            aria-label={`View ${task.name} details`}
                            className="rounded-lg p-2 text-slate-600 hover:bg-slate-100"
                          >
                            <ExternalLink className="h-4 w-4" />
                          </Link>

                          <button
                            type="button"
                            onClick={() => setTaskToDelete(task)}
                            title="Delete task"
                            aria-label={`Delete ${task.name}`}
                            className="rounded-lg p-2 text-rose-600 hover:bg-rose-50"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Card List (<= 768px / 375px safe) */}
          <div className="divide-y divide-slate-100 md:hidden">
            {data.data.map((task) => {
              const cronInfo = describeCron(task.schedule);
              return (
                <div key={task.id} className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link
                        href={`/tasks/${task.id}`}
                        className="block truncate font-semibold text-slate-900 hover:text-indigo-600"
                      >
                        {task.name}
                      </Link>
                      <code className="mt-1 inline-block rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-700">
                        {task.schedule}
                      </code>
                    </div>
                    <TaskStatusBadge status={task.status} lastRunStatus={task.lastRunStatus} />
                  </div>

                  <p className="text-xs text-slate-500">
                    {cronInfo.text} · {task.timezone}
                  </p>

                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      Last: <LastRunBadge lastRunStatus={task.lastRunStatus} />
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" />
                      {task.status === 'active' ? formatDateTime(task.nextRunAt) : 'Paused'}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => runMutation.mutate(task.id)}
                      disabled={task.status === 'paused' || runMutation.isPending}
                      className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 disabled:opacity-40"
                    >
                      <Zap className="h-3.5 w-3.5" />
                      Run
                    </button>
                    {task.status === 'active' ? (
                      <button
                        type="button"
                        onClick={() => pauseMutation.mutate(task.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-medium text-slate-700"
                      >
                        <Pause className="h-3.5 w-3.5" />
                        Pause
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => resumeMutation.mutate(task.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-xs font-medium text-emerald-700"
                      >
                        <Play className="h-3.5 w-3.5" />
                        Resume
                      </button>
                    )}
                    <Link
                      href={`/tasks/${task.id}/edit`}
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-medium text-slate-700"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit
                    </Link>
                    <button
                      type="button"
                      onClick={() => setTaskToDelete(task)}
                      className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2.5 py-1.5 text-xs font-medium text-rose-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <Pagination
            page={data.meta.page}
            limit={data.meta.limit}
            total={data.meta.total}
            onPageChange={setPage}
          />
        </div>
      )}

      <ConfirmDialog
        open={Boolean(taskToDelete)}
        title="Delete scheduled task?"
        description={
          taskToDelete
            ? `Are you sure you want to permanently delete "${taskToDelete.name}"? Its cron schedule and all execution logs will also be deleted.`
            : ''
        }
        confirmLabel="Delete task"
        loading={deleteMutation.isPending}
        onConfirm={handleConfirmDelete}
        onCancel={() => setTaskToDelete(null)}
      />
    </div>
  );
}
