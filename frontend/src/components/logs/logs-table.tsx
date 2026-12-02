'use client';

import { Activity, ChevronDown, ChevronUp } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { EmptyState } from '@/components/ui/empty-state';
import { Pagination } from '@/components/ui/pagination';
import { Skeleton } from '@/components/ui/skeleton';
import { LogStatusBadge } from '@/components/ui/status-badge';
import { formatDateTime } from '@/lib/formatters';
import type { PaginatedResponse, TaskLog } from '@/types';

interface LogsTableProps {
  data?: PaginatedResponse<TaskLog>;
  isLoading: boolean;
  showTaskColumn?: boolean;
  onPageChange: (page: number) => void;
}

export function LogsTable({
  data,
  isLoading,
  showTaskColumn = false,
  onPageChange,
}: LogsTableProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  if (isLoading) {
    return (
      <div className="space-y-2.5">
        <Skeleton className="h-14" />
        <Skeleton className="h-14" />
        <Skeleton className="h-14" />
      </div>
    );
  }

  if (!data || data.data.length === 0) {
    return (
      <EmptyState
        icon={<Activity className="h-6 w-6" />}
        title="No execution logs yet"
        description="Logs will appear here as soon as scheduled or manual webhook deliveries run."
      />
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
      {/* Desktop Table */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-100 bg-slate-50/70 text-xs font-semibold text-slate-500 uppercase">
            <tr>
              <th className="px-4 py-3">Executed At</th>
              {showTaskColumn && <th className="px-4 py-3">Task</th>}
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Attempt</th>
              <th className="px-4 py-3">HTTP</th>
              <th className="px-4 py-3">Duration</th>
              <th className="px-4 py-3">Message</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {data.data.map((log) => {
              const isExpanded = expandedId === log.id;
              const isLong = log.message.length > 80;
              return (
                <tr key={log.id} className="align-top transition hover:bg-slate-50/60">
                  <td className="px-4 py-3.5 text-xs whitespace-nowrap text-slate-600">
                    {formatDateTime(log.executedAt)}
                  </td>
                  {showTaskColumn && (
                    <td className="max-w-[180px] truncate px-4 py-3.5 text-xs font-semibold text-slate-900">
                      <Link href={`/tasks/${log.taskId}`} className="hover:text-indigo-600">
                        {log.taskName ?? log.taskId.slice(0, 8)}
                      </Link>
                    </td>
                  )}
                  <td className="px-4 py-3.5 whitespace-nowrap">
                    <LogStatusBadge status={log.status} />
                  </td>
                  <td className="px-4 py-3.5 text-xs whitespace-nowrap text-slate-700">
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono">
                      #{log.retryCount}
                    </span>
                  </td>
                  <td className="px-4 py-3.5 font-mono text-xs whitespace-nowrap text-slate-600">
                    {log.httpStatus ?? '—'}
                  </td>
                  <td className="px-4 py-3.5 font-mono text-xs whitespace-nowrap text-slate-600">
                    {log.durationMs !== null ? `${log.durationMs}ms` : '—'}
                  </td>
                  <td className="max-w-md px-4 py-3.5 text-xs text-slate-700">
                    <div className="flex items-start justify-between gap-2">
                      <p className={isExpanded ? 'break-words whitespace-pre-wrap' : 'line-clamp-1'}>
                        {log.message}
                      </p>
                      {isLong && (
                        <button
                          type="button"
                          onClick={() => setExpandedId(isExpanded ? null : log.id)}
                          aria-label={isExpanded ? 'Collapse log message' : 'Expand log message'}
                          className="shrink-0 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                        >
                          {isExpanded ? (
                            <ChevronUp className="h-4 w-4" />
                          ) : (
                            <ChevronDown className="h-4 w-4" />
                          )}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile Cards */}
      <div className="divide-y divide-slate-100 md:hidden">
        {data.data.map((log) => {
          const isExpanded = expandedId === log.id;
          return (
            <div key={log.id} className="space-y-2 p-4">
              <div className="flex items-center justify-between gap-2">
                <LogStatusBadge status={log.status} />
                <span className="text-[11px] text-slate-400">
                  {formatDateTime(log.executedAt)}
                </span>
              </div>

              {showTaskColumn && (
                <Link
                  href={`/tasks/${log.taskId}`}
                  className="block truncate text-sm font-semibold text-slate-900 hover:text-indigo-600"
                >
                  {log.taskName ?? log.taskId}
                </Link>
              )}

              <div className="flex flex-wrap gap-2 text-xs text-slate-500">
                <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono">
                  Retry #{log.retryCount}
                </span>
                <span>HTTP: {log.httpStatus ?? '—'}</span>
                <span>{log.durationMs !== null ? `${log.durationMs}ms` : '—'}</span>
              </div>

              <button
                type="button"
                onClick={() => setExpandedId(isExpanded ? null : log.id)}
                className="w-full text-left text-xs text-slate-700"
              >
                <p className={isExpanded ? 'break-words whitespace-pre-wrap' : 'line-clamp-2'}>
                  {log.message}
                </p>
              </button>
            </div>
          );
        })}
      </div>

      <Pagination
        page={data.meta.page}
        limit={data.meta.limit}
        total={data.meta.total}
        onPageChange={onPageChange}
      />
    </div>
  );
}
