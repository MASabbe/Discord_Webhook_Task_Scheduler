'use client';

import { RefreshCw, RotateCcw } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { LogsTable } from '@/components/logs/logs-table';
import { Skeleton } from '@/components/ui/skeleton';
import { useLogs } from '@/hooks/use-logs';
import { useTasks } from '@/hooks/use-tasks';
import { cn } from '@/lib/cn';
import type { TaskLogStatus } from '@/types';

function GlobalLogsContent() {
  const searchParams = useSearchParams();
  const initialStatus = (searchParams.get('status') as TaskLogStatus | null) ?? '';

  const [page, setPage] = useState(1);
  const [taskId, setTaskId] = useState('');
  const [status, setStatus] = useState<TaskLogStatus | ''>(
    initialStatus === 'success' || initialStatus === 'failed' || initialStatus === 'retrying'
      ? initialStatus
      : '',
  );
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const { data: tasksData } = useTasks({ page: 1, limit: 100 });
  const { data, isLoading, refetch, isFetching } = useLogs({
    page,
    limit: 20,
    taskId: taskId || undefined,
    status,
    from: from || undefined,
    to: to || undefined,
  });

  const hasFilters = Boolean(taskId || status || from || to);

  function resetFilters() {
    setTaskId('');
    setStatus('');
    setFrom('');
    setTo('');
    setPage(1);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Execution Logs</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Audit every Discord webhook attempt, retry count, HTTP status, and error detail.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void refetch()}
          disabled={isFetching}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 shadow-xs hover:bg-slate-50 disabled:opacity-60"
        >
          <RefreshCw className={cn('h-4 w-4', isFetching && 'animate-spin')} />
          Refresh
        </button>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs sm:grid-cols-2 lg:grid-cols-5">
        <select
          aria-label="Filter by task"
          value={taskId}
          onChange={(e) => {
            setTaskId(e.target.value);
            setPage(1);
          }}
          className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:bg-white focus:outline-none"
        >
          <option value="">All tasks</option>
          {tasksData?.data.map((task) => (
            <option key={task.id} value={task.id}>
              {task.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by status"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value as TaskLogStatus | '');
            setPage(1);
          }}
          className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:bg-white focus:outline-none"
        >
          <option value="">All statuses</option>
          <option value="success">Success</option>
          <option value="retrying">Retrying</option>
          <option value="failed">Failed</option>
        </select>

        <input
          type="datetime-local"
          aria-label="From date"
          value={from}
          onChange={(e) => {
            setFrom(e.target.value);
            setPage(1);
          }}
          className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-700 focus:border-indigo-500 focus:bg-white focus:outline-none"
        />

        <input
          type="datetime-local"
          aria-label="To date"
          value={to}
          onChange={(e) => {
            setTo(e.target.value);
            setPage(1);
          }}
          className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-700 focus:border-indigo-500 focus:bg-white focus:outline-none"
        />

        <button
          type="button"
          onClick={resetFilters}
          disabled={!hasFilters}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Clear filters
        </button>
      </div>

      <LogsTable data={data} isLoading={isLoading} showTaskColumn onPageChange={setPage} />
    </div>
  );
}

export function GlobalLogsView() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <Skeleton className="h-10 w-52" />
          <Skeleton className="h-64" />
        </div>
      }
    >
      <GlobalLogsContent />
    </Suspense>
  );
}
