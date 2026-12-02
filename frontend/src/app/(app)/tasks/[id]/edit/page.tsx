'use client';

import { AlertCircle } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { TaskForm } from '@/components/tasks/task-form';
import { Skeleton } from '@/components/ui/skeleton';
import { useTask } from '@/hooks/use-tasks';

export default function EditTaskPage() {
  const params = useParams<{ id: string }>();
  const { data: task, isLoading, isError } = useTask(params.id);

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-[520px]" />
      </div>
    );
  }

  if (isError || !task) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-white p-8 text-center">
        <AlertCircle className="mx-auto h-10 w-10 text-rose-500" />
        <h2 className="mt-3 text-base font-semibold text-slate-900">Task not found</h2>
        <p className="mt-1 text-sm text-slate-500">
          The task you are trying to edit could not be loaded.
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

  return <TaskForm mode="edit" initialTask={task} />;
}
