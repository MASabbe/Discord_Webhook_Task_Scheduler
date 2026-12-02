'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Code2,
  Loader2,
  RotateCcw,
  Save,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { DiscordPreview } from '@/components/tasks/discord-preview';
import { useCreateTask, useUpdateTask } from '@/hooks/use-tasks';
import { cn } from '@/lib/cn';
import { describeCron } from '@/lib/formatters';
import {
  COMMON_TIMEZONES,
  CRON_PRESETS,
  DEFAULT_DISCORD_PAYLOAD,
  DISCORD_WEBHOOK_URL_REGEX,
  isValidIanaTimezone,
  validateDiscordPayloadClient,
} from '@/lib/validators';
import type { DiscordWebhookPayload, Task } from '@/types';

function buildSchema(mode: 'create' | 'edit') {
  return z.object({
    name: z.string().trim().min(1, 'Task name is required').max(120, 'Max 120 characters'),
    description: z.string().max(2000, 'Max 2000 characters').optional().or(z.literal('')),
    schedule: z
      .string()
      .trim()
      .refine((val) => describeCron(val).valid, {
        message: 'Enter a valid 5-field cron expression (e.g. "*/5 * * * *")',
      }),
    timezone: z
      .string()
      .trim()
      .refine((val) => isValidIanaTimezone(val), {
        message: 'Enter a valid IANA timezone (e.g. "UTC", "Asia/Jakarta")',
      }),
    webhookUrl:
      mode === 'create'
        ? z
            .string()
            .trim()
            .regex(
              DISCORD_WEBHOOK_URL_REGEX,
              'Must be a valid HTTPS Discord webhook URL (https://discord.com/api/webhooks/<id>/<token>)',
            )
        : z
            .string()
            .trim()
            .refine((val) => val === '' || DISCORD_WEBHOOK_URL_REGEX.test(val), {
              message:
                'Leave blank to keep existing URL, or provide a valid HTTPS Discord webhook URL',
            }),
    payloadText: z.string().superRefine((val, ctx) => {
      let parsed: unknown;
      try {
        parsed = JSON.parse(val);
      } catch (e) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Invalid JSON: ${e instanceof Error ? e.message : 'syntax error'}`,
        });
        return;
      }
      const payloadErrors = validateDiscordPayloadClient(parsed);
      if (payloadErrors.length > 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: payloadErrors.join('; '),
        });
      }
    }),
    maxRetry: z.coerce.number().int().min(0, 'Min 0').max(10, 'Max 10'),
    retryDelaySeconds: z.coerce.number().int().min(1, 'Min 1s').max(3600, 'Max 3600s'),
    status: z.enum(['active', 'paused']),
  });
}

type TaskFormValues = z.infer<ReturnType<typeof buildSchema>>;

interface TaskFormProps {
  mode: 'create' | 'edit';
  initialTask?: Task;
}

export function TaskForm({ mode, initialTask }: TaskFormProps) {
  const router = useRouter();
  const createMutation = useCreateTask();
  const updateMutation = useUpdateTask(initialTask?.id ?? '');

  const schema = useMemo(() => buildSchema(mode), [mode]);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<TaskFormValues>({
    resolver: zodResolver(schema),
    defaultValues: initialTask
      ? {
          name: initialTask.name,
          description: initialTask.description ?? '',
          schedule: initialTask.schedule,
          timezone: initialTask.timezone,
          webhookUrl: '',
          payloadText: JSON.stringify(initialTask.payload, null, 2),
          maxRetry: initialTask.maxRetry,
          retryDelaySeconds: initialTask.retryDelaySeconds,
          status: initialTask.status,
        }
      : {
          name: '',
          description: '',
          schedule: '*/5 * * * *',
          timezone: 'UTC',
          webhookUrl: '',
          payloadText: JSON.stringify(DEFAULT_DISCORD_PAYLOAD, null, 2),
          maxRetry: 3,
          retryDelaySeconds: 30,
          status: 'active',
        },
  });

  const watchedSchedule = watch('schedule');
  const watchedPayloadText = watch('payloadText');
  const watchedMaxRetry = Number(watch('maxRetry')) || 0;
  const watchedRetryDelay = Number(watch('retryDelaySeconds')) || 30;
  const watchedStatus = watch('status');

  const cronPreview = useMemo(() => describeCron(watchedSchedule || ''), [watchedSchedule]);

  const parsedPayloadState = useMemo(() => {
    try {
      const parsed = JSON.parse(watchedPayloadText) as DiscordWebhookPayload;
      const validationErrors = validateDiscordPayloadClient(parsed);
      return {
        payload: parsed,
        parseError: null as string | null,
        validationErrors,
      };
    } catch (e) {
      return {
        payload: null,
        parseError: e instanceof Error ? e.message : 'Invalid JSON',
        validationErrors: [] as string[],
      };
    }
  }, [watchedPayloadText]);

  const retrySchedulePreview = useMemo(() => {
    if (watchedMaxRetry <= 0) return 'No retries (1 total attempt)';
    const steps = Array.from({ length: Math.min(watchedMaxRetry, 5) }, (_, i) => {
      const sec = Math.min(watchedRetryDelay * 2 ** i, 3600);
      return `${sec}s`;
    });
    const suffix = watchedMaxRetry > 5 ? ', …' : '';
    return `${watchedMaxRetry + 1} total attempts · backoff: ${steps.join(' → ')}${suffix}`;
  }, [watchedMaxRetry, watchedRetryDelay]);

  function handleFormatJson() {
    try {
      const parsed = JSON.parse(watchedPayloadText);
      setValue('payloadText', JSON.stringify(parsed, null, 2), { shouldValidate: true });
    } catch {
      // Leave user input intact so they can fix syntax error
    }
  }

  function handleResetTemplate() {
    setValue('payloadText', JSON.stringify(DEFAULT_DISCORD_PAYLOAD, null, 2), {
      shouldValidate: true,
    });
  }

  async function onSubmit(values: TaskFormValues) {
    const parsedPayload = JSON.parse(values.payloadText) as DiscordWebhookPayload;

    if (mode === 'create') {
      const created = await createMutation.mutateAsync({
        name: values.name,
        description: values.description?.trim() ? values.description.trim() : null,
        schedule: values.schedule,
        timezone: values.timezone,
        webhookUrl: values.webhookUrl,
        payload: parsedPayload,
        maxRetry: values.maxRetry,
        retryDelaySeconds: values.retryDelaySeconds,
        status: values.status,
      });
      router.push(`/tasks/${created.id}`);
      return;
    }

    const updated = await updateMutation.mutateAsync({
      name: values.name,
      description: values.description?.trim() ? values.description.trim() : null,
      schedule: values.schedule,
      timezone: values.timezone,
      ...(values.webhookUrl.trim() ? { webhookUrl: values.webhookUrl.trim() } : {}),
      payload: parsedPayload,
      maxRetry: values.maxRetry,
      retryDelaySeconds: values.retryDelaySeconds,
      status: values.status,
    });
    router.push(`/tasks/${updated.id}`);
  }

  const isPending = createMutation.isPending || updateMutation.isPending;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            href={mode === 'edit' && initialTask ? `/tasks/${initialTask.id}` : '/tasks'}
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {mode === 'edit' ? 'Back to Task Detail' : 'Back to Tasks'}
          </Link>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {mode === 'create' ? 'Create Scheduled Task' : `Edit Task: ${initialTask?.name}`}
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Configure cron schedule, Discord webhook destination, retry policy, and message payload.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left Column: Task Details & Payload Editor */}
        <div className="space-y-6 xl:col-span-7">
          <section className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
            <h2 className="text-base font-semibold text-slate-900">General & Schedule</h2>

            <div>
              <label htmlFor="name" className="mb-1.5 block text-sm font-medium text-slate-700">
                Task Name <span className="text-rose-500">*</span>
              </label>
              <input
                id="name"
                type="text"
                placeholder="e.g. Daily Standup Reminder"
                {...register('name')}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
              />
              {errors.name && <p className="mt-1 text-xs text-rose-600">{errors.name.message}</p>}
            </div>

            <div>
              <label
                htmlFor="description"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Description
              </label>
              <textarea
                id="description"
                rows={2}
                placeholder="Optional note about what this webhook sends..."
                {...register('description')}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
              />
              {errors.description && (
                <p className="mt-1 text-xs text-rose-600">{errors.description.message}</p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="schedule"
                  className="mb-1.5 block text-sm font-medium text-slate-700"
                >
                  Cron Schedule (5-field) <span className="text-rose-500">*</span>
                </label>
                <input
                  id="schedule"
                  type="text"
                  placeholder="*/5 * * * *"
                  {...register('schedule')}
                  className="w-full rounded-xl border border-slate-300 font-mono text-sm text-slate-900 px-3.5 py-2.5 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
                />
                <div
                  className={cn(
                    'mt-1.5 flex items-center gap-1.5 text-xs',
                    cronPreview.valid ? 'text-emerald-700' : 'text-rose-600',
                  )}
                >
                  {cronPreview.valid ? (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  ) : (
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  )}
                  <span>{cronPreview.text}</span>
                </div>
                {errors.schedule && (
                  <p className="mt-1 text-xs text-rose-600">{errors.schedule.message}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="timezone"
                  className="mb-1.5 block text-sm font-medium text-slate-700"
                >
                  Timezone (IANA) <span className="text-rose-500">*</span>
                </label>
                <input
                  id="timezone"
                  type="text"
                  list="iana-timezones"
                  placeholder="UTC"
                  {...register('timezone')}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
                />
                <datalist id="iana-timezones">
                  {COMMON_TIMEZONES.map((tz) => (
                    <option key={tz} value={tz} />
                  ))}
                </datalist>
                {errors.timezone && (
                  <p className="mt-1 text-xs text-rose-600">{errors.timezone.message}</p>
                )}
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-medium text-slate-500">Quick cron presets:</p>
              <div className="flex flex-wrap gap-1.5">
                {CRON_PRESETS.map((preset) => (
                  <button
                    key={preset.value}
                    type="button"
                    onClick={() =>
                      setValue('schedule', preset.value, { shouldValidate: true, shouldDirty: true })
                    }
                    className={cn(
                      'rounded-lg border px-2.5 py-1 text-xs font-medium transition',
                      watchedSchedule === preset.value
                        ? 'border-indigo-300 bg-indigo-50 text-indigo-700'
                        : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100',
                    )}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          </section>

          <section className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
            <h2 className="text-base font-semibold text-slate-900">
              Discord Webhook & Retry Policy
            </h2>

            <div>
              <label
                htmlFor="webhookUrl"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Discord Webhook URL{' '}
                {mode === 'create' ? (
                  <span className="text-rose-500">*</span>
                ) : (
                  <span className="text-xs font-normal text-slate-400">(optional on edit)</span>
                )}
              </label>
              <input
                id="webhookUrl"
                type="url"
                placeholder={
                  mode === 'edit' && initialTask
                    ? `Current: ${initialTask.webhookUrl} (leave blank to keep)`
                    : 'https://discord.com/api/webhooks/123456789/your-token'
                }
                {...register('webhookUrl')}
                className="w-full rounded-xl border border-slate-300 font-mono text-xs text-slate-900 px-3.5 py-2.5 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
              />
              {errors.webhookUrl && (
                <p className="mt-1 text-xs text-rose-600">{errors.webhookUrl.message}</p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="maxRetry"
                  className="mb-1.5 block text-sm font-medium text-slate-700"
                >
                  Max Retries (0–10)
                </label>
                <input
                  id="maxRetry"
                  type="number"
                  min={0}
                  max={10}
                  {...register('maxRetry')}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
                {errors.maxRetry && (
                  <p className="mt-1 text-xs text-rose-600">{errors.maxRetry.message}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="retryDelaySeconds"
                  className="mb-1.5 block text-sm font-medium text-slate-700"
                >
                  Base Delay (sec)
                </label>
                <input
                  id="retryDelaySeconds"
                  type="number"
                  min={1}
                  max={3600}
                  {...register('retryDelaySeconds')}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
                {errors.retryDelaySeconds && (
                  <p className="mt-1 text-xs text-rose-600">{errors.retryDelaySeconds.message}</p>
                )}
              </div>

              <div>
                <span className="mb-1.5 block text-sm font-medium text-slate-700">Task Status</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={watchedStatus === 'active'}
                  onClick={() =>
                    setValue('status', watchedStatus === 'active' ? 'paused' : 'active', {
                      shouldDirty: true,
                    })
                  }
                  className={cn(
                    'flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-sm font-medium transition',
                    watchedStatus === 'active'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                      : 'border-slate-200 bg-slate-100 text-slate-600',
                  )}
                >
                  <span>{watchedStatus === 'active' ? 'Active' : 'Paused'}</span>
                  <span
                    className={cn(
                      'inline-block h-4 w-7 rounded-full p-0.5 transition',
                      watchedStatus === 'active' ? 'bg-emerald-500' : 'bg-slate-400',
                    )}
                  >
                    <span
                      className={cn(
                        'block h-3 w-3 rounded-full bg-white transition-transform',
                        watchedStatus === 'active' ? 'translate-x-3' : 'translate-x-0',
                      )}
                    />
                  </span>
                </button>
              </div>
            </div>

            <p className="rounded-xl bg-slate-50 px-3.5 py-2 text-xs text-slate-600">
              {retrySchedulePreview}
            </p>
          </section>

          <section className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Discord JSON Payload</h2>
                <p className="text-xs text-slate-500">
                  Sent byte-for-byte to Discord. Must include content or embeds.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleFormatJson}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Code2 className="h-3.5 w-3.5" />
                  Format
                </button>
                <button
                  type="button"
                  onClick={handleResetTemplate}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Template
                </button>
              </div>
            </div>

            <textarea
              id="payloadText"
              rows={14}
              spellCheck={false}
              {...register('payloadText')}
              className="w-full rounded-xl border border-slate-300 bg-slate-950 p-4 font-mono text-xs leading-relaxed text-emerald-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
            />

            {parsedPayloadState.parseError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs text-rose-700">
                JSON syntax error: {parsedPayloadState.parseError}
              </div>
            )}

            {parsedPayloadState.validationErrors.length > 0 && (
              <ul className="space-y-1 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
                {parsedPayloadState.validationErrors.map((err, i) => (
                  <li key={i}>• {err}</li>
                ))}
              </ul>
            )}

            {errors.payloadText && (
              <p className="text-xs text-rose-600">{errors.payloadText.message}</p>
            )}
          </section>
        </div>

        {/* Right Column: Live Discord Preview & Submit */}
        <div className="space-y-5 xl:col-span-5">
          <div className="sticky top-6 space-y-5">
            <DiscordPreview
              payload={parsedPayloadState.payload}
              parseError={parsedPayloadState.parseError}
            />

            <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs sm:flex-row sm:items-center sm:justify-end">
              <Link
                href={mode === 'edit' && initialTask ? `/tasks/${initialTask.id}` : '/tasks'}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-center text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </Link>
              <button
                type="submit"
                disabled={isPending}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    <Save className="h-4 w-4" />
                    {mode === 'create' ? 'Create Task' : 'Save Changes'}
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
