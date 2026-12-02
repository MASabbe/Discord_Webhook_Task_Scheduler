'use client';

import {
  AlertCircle,
  ArrowLeft,
  Clock,
  Globe,
  Pause,
  Pencil,
  Play,
  Repeat,
  Trash2,
  Webhook,
  Zap,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { LogsTable } from '@/components/logs/logs-table';
import { DiscordPreview } from '@/components/tasks/discord-preview';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { LastRunBadge, TaskStatusBadge } from '@/components/ui/status-badge';
import { useTaskLogs } from '@/hooks/use-logs';
import {
  useDeleteTask,
  usePauseTask,
  useResumeTask,
  useRunTask,
  useTask,
} from '@/hooks/use-tasks';
import { describeCron, formatDateTime, formatRelativeTime } from '@/lib/formatters';
import type { TaskLogStatus } from '@/types';

export function TaskDetailView({ taskId }: { taskId: string }) {
  const router = useRouter();
  const [logPage, setLogPage] = useState(1);
  const [logStatus, setLogStatus] = useState<TaskLogStatus | ''>('');
  const [deleteOpen, setDeleteOpen] = useState(false);

  const { data: task, isLoading, isError } = useTask(taskId);
  const { data: logs, isLoading: logsLoading } = useTaskLogs(taskId, {
    page: logPage,
    limit: 15,
    status: logStatus,
  });

  const pauseMutation = usePauseTask();
  const resumeMutation = useResumeTask();
  const runMutation = useRunTask();
  const deleteMutation = useDeleteTask();

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-72" />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <Skeleton className="h-64 lg:col-span-7" />
          <Skeleton className="h-64 lg:col-span-5" />
        </div>
        <Skeleton className="h-72" />
      </div>
    );
  }

  if (isError || !task) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-white p-8 text-center">
        <AlertCircle className="mx-auto h-10 w-10 text-rose-500" />
        <h2 className="mt-3 text-base font-semibold text-slate-900">Task not found</h2>
        <p className="mt-1 text-sm text-slate-500">
          This task may have been deleted or the ID is invalid.
        </p>
        <Link
          href="/tasks"
          className="mt-4 inline-flex rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          Back to Tasks
        </Link>
      </div>
    );
  }

  const cronInfo = describeCron(task.schedule);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <Link
            href="/tasks"
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Tasks
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">{task.name}</h1>
            <TaskStatusBadge status={task.status} lastRunStatus={task.lastRunStatus} />
          </div>
          {task.description && (
            <p className="mt-1.5 max-w-2xl text-sm text-slate-500">{task.description}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => runMutation.mutate(task.id)}
            disabled={task.status === 'paused' || runMutation.isPending}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Zap className="h-4 w-4" />
            Run Now
          </button>

          {task.status === 'active' ? (
            <button
              type="button"
              onClick={() => pauseMutation.mutate(task.id)}
              disabled={pauseMutation.isPending}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <Pause className="h-4 w-4" />
              Pause
            </button>
          ) : (
            <button
              type="button"
              onClick={() => resumeMutation.mutate(task.id)}
              disabled={resumeMutation.isPending}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-sm font-semibold text-emerald-700 hover:bg-emerald-100"
            >
              <Play className="h-4 w-4" />
              Resume
            </button>
          )}

          <Link
            href={`/tasks/${task.id}/edit`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <Pencil className="h-4 w-4" />
            Edit
          </Link>

          <button
            type="button"
            onClick={() => setDeleteOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-sm font-medium text-rose-700 hover:bg-rose-100"
          >
            <Trash2 className="h-4 w-4" />
            Delete
          </button>
        </div>
      </div>

      {/* Info + Discord Preview */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs lg:col-span-7">
          <h2 className="text-base font-semibold text-slate-900">Configuration</h2>

          <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
            <div className="rounded-xl bg-slate-50 p-3.5">
              <dt className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                <Clock className="h-3.5 w-3.5" />
                Schedule
              </dt>
              <dd className="mt-1">
                <code className="rounded bg-white px-2 py-0.5 text-xs font-semibold text-slate-800 ring-1 ring-slate-200">
                  {task.schedule}
                </code>
                <p className="mt-1 text-xs text-slate-600">{cronInfo.text}</p>
              </dd>
            </div>

            <div className="rounded-xl bg-slate-50 p-3.5">
              <dt className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                <Globe className="h-3.5 w-3.5" />
                Timezone & Next Run
              </dt>
              <dd className="mt-1 text-xs text-slate-700">
                <p className="font-semibold text-slate-900">{task.timezone}</p>
                <p className="mt-0.5 text-slate-500">
                  Next: {task.status === 'active' ? formatDateTime(task.nextRunAt) : 'Paused'}
                </p>
              </dd>
            </div>

            <div className="rounded-xl bg-slate-50 p-3.5">
              <dt className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                <Repeat className="h-3.5 w-3.5" />
                Retry Policy
              </dt>
              <dd className="mt-1 text-xs text-slate-700">
                <p className="font-semibold text-slate-900">
                  Up to {task.maxRetry} {task.maxRetry === 1 ? 'retry' : 'retries'} (
                  {task.maxRetry + 1} attempts)
                </p>
                <p className="mt-0.5 text-slate-500">
                  Exponential backoff from {task.retryDelaySeconds}s
                </p>
              </dd>
            </div>

            <div className="rounded-xl bg-slate-50 p-3.5">
              <dt className="text-xs font-medium text-slate-500">Last Execution</dt>
              <dd className="mt-1 flex items-center gap-2">
                <LastRunBadge lastRunStatus={task.lastRunStatus} />
                <span className="text-xs text-slate-500">{formatRelativeTime(task.lastRunAt)}</span>
              </dd>
            </div>

            <div className="rounded-xl bg-slate-50 p-3.5 sm:col-span-2">
              <dt className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                <Webhook className="h-3.5 w-3.5" />
                Masked Discord Webhook URL
              </dt>
              <dd className="mt-1 break-all font-mono text-xs text-slate-700">{task.webhookUrl}</dd>
            </div>
          </dl>
        </div>

        <div className="lg:col-span-5">
          <DiscordPreview payload={task.payload} />
        </div>
      </div>

      {/* Task Logs */}
      <section className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Execution History</h2>
            <p className="text-xs text-slate-500">
              One row per delivery attempt, including retries.
            </p>
          </div>
          <select
            aria-label="Filter logs by status"
            value={logStatus}
            onChange={(e) => {
              setLogStatus(e.target.value as TaskLogStatus | '');
              setLogPage(1);
            }}
            className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-700 shadow-xs focus:border-indigo-500 focus:outline-none"
          >
            <option value="">All statuses</option>
            <option value="success">Success</option>
            <option value="retrying">Retrying</option>
            <option value="failed">Failed</option>
          </select>
        </div>

        <LogsTable data={logs} isLoading={logsLoading} onPageChange={setLogPage} />
      </section>

      <ConfirmDialog
        open={deleteOpen}
        title="Delete scheduled task?"
        description={`Permanently delete "${task.name}"? Its BullMQ schedule and all execution logs will be deleted.`}
        confirmLabel="Delete task"
        loading={deleteMutation.isPending}
        onConfirm={() => {
          deleteMutation.mutate(task.id, {
            onSuccess: () => {
              setDeleteOpen(false);
              router.push('/tasks');
            },
          });
        }}
        onCancel={() => setDeleteOpen(false)}
      />
    </div>
  );
}
