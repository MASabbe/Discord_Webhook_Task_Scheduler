import { cn } from '@/lib/cn';
import type { LastRunStatus, TaskLogStatus, TaskStatus } from '@/types';

export function TaskStatusBadge({
  status,
  lastRunStatus,
}: {
  status: TaskStatus;
  lastRunStatus?: LastRunStatus;
}) {
  if (status === 'paused') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600 ring-1 ring-inset ring-slate-200">
        <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
        Paused
      </span>
    );
  }

  if (lastRunStatus === 'failed') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-medium text-rose-700 ring-1 ring-inset ring-rose-200">
        <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
        Active · Failed
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-inset ring-emerald-200">
      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
      Active
    </span>
  );
}

export function LastRunBadge({ lastRunStatus }: { lastRunStatus: LastRunStatus }) {
  if (lastRunStatus === 'success') {
    return (
      <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-inset ring-emerald-200">
        Success
      </span>
    );
  }
  if (lastRunStatus === 'failed') {
    return (
      <span className="inline-flex items-center rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-medium text-rose-700 ring-1 ring-inset ring-rose-200">
        Failed
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full bg-zinc-100 px-2.5 py-0.5 text-xs font-medium text-zinc-600 ring-1 ring-inset ring-zinc-200">
      Never run
    </span>
  );
}

export function LogStatusBadge({ status }: { status: TaskLogStatus }) {
  const styles: Record<TaskLogStatus, string> = {
    success: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    retrying: 'bg-amber-50 text-amber-700 ring-amber-200',
    failed: 'bg-rose-50 text-rose-700 ring-rose-200',
  };

  const labels: Record<TaskLogStatus, string> = {
    success: 'Success',
    retrying: 'Retrying',
    failed: 'Failed',
  };

  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset',
        styles[status],
      )}
    >
      {labels[status]}
    </span>
  );
}
