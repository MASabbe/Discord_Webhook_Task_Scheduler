import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Job, UnrecoverableError } from 'bullmq';
import { Repository } from 'typeorm';
import { EnvironmentVariables } from '../config/env.validation';
import { DiscordService } from '../discord/discord.service';
import { LogsService } from '../logs/logs.service';
import { Task } from '../tasks/entities/task.entity';
import { computeNextRunAt } from '../tasks/utils/cron.util';
import { TASK_EXECUTION_QUEUE } from './scheduler.constants';
import { TaskExecutionJobData } from './scheduler.service';
import { TaskLockService } from './task-lock.service';
import {
  calculateRetryDelayMs,
  TaskExecutionRetryableError,
} from './utils/retry-backoff.util';

export function customDiscordBackoffStrategy(
  attemptsMade: number,
  _type?: string,
  err?: Error,
): number {
  if (err instanceof TaskExecutionRetryableError) {
    return err.delayMs;
  }

  // Fallback exponential delay if an unexpected error bypassed TaskExecutionRetryableError.
  return calculateRetryDelayMs({
    retryCount: Math.max(0, attemptsMade - 1),
    baseDelaySeconds: 30,
    maxDelaySeconds: 3600,
  });
}

@Processor(TASK_EXECUTION_QUEUE, {
  concurrency: 5,
  settings: {
    backoffStrategy: customDiscordBackoffStrategy,
  },
})
export class TaskExecutionProcessor extends WorkerHost {
  private readonly logger = new Logger(TaskExecutionProcessor.name);
  private readonly maxDelaySeconds: number;

  constructor(
    @InjectRepository(Task)
    private readonly taskRepository: Repository<Task>,
    private readonly discordService: DiscordService,
    private readonly logsService: LogsService,
    private readonly taskLockService: TaskLockService,
    configService: ConfigService<EnvironmentVariables, true>,
  ) {
    super();
    this.maxDelaySeconds = configService.get('RETRY_MAX_DELAY_SECONDS', { infer: true });
  }

  async process(job: Job<TaskExecutionJobData>): Promise<void> {
    const { taskId } = job.data;
    const retryCount = job.attemptsMade;
    const executedAt = new Date();

    const task = await this.taskRepository.findOne({ where: { id: taskId } });
    if (!task || task.status === 'paused') {
      this.logger.debug(
        { taskId, attempt: retryCount, reason: task ? 'paused' : 'missing' },
        'Skipping task execution because task is missing or paused',
      );
      return;
    }

    const lockToken = await this.taskLockService.acquire(taskId);
    if (!lockToken) {
      this.logger.warn(
        { taskId, attempt: retryCount },
        'Skipping overlapping execution because a previous attempt is still running',
      );
      return;
    }

    try {
      const result = await this.discordService.sendWebhook(task.webhookUrl, task.payload);
      const nextRunAt = computeNextRunAt(task.schedule, task.timezone);

      if (result.ok) {
        await this.logsService.createLog({
          taskId: task.id,
          executedAt,
          status: 'success',
          retryCount,
          httpStatus: result.httpStatus,
          durationMs: result.durationMs,
          message: result.message,
        });

        await this.taskRepository.update(task.id, {
          lastRunStatus: 'success',
          lastRunAt: executedAt,
          nextRunAt,
        });

        this.logger.log(
          { taskId: task.id, attempt: retryCount, durationMs: result.durationMs },
          'Task executed successfully',
        );
        return;
      }

      const retriesRemaining = retryCount < task.maxRetry;

      if (retriesRemaining) {
        const delayMs = calculateRetryDelayMs({
          retryCount,
          baseDelaySeconds: task.retryDelaySeconds,
          maxDelaySeconds: this.maxDelaySeconds,
          retryAfterSeconds: result.retryAfterSeconds,
        });

        await this.logsService.createLog({
          taskId: task.id,
          executedAt,
          status: 'retrying',
          retryCount,
          httpStatus: result.httpStatus,
          durationMs: result.durationMs,
          message: result.message,
        });

        this.logger.warn(
          {
            taskId: task.id,
            attempt: retryCount,
            durationMs: result.durationMs,
            nextRetryDelayMs: delayMs,
          },
          'Task execution failed; scheduling retry',
        );

        throw new TaskExecutionRetryableError(result.message, delayMs);
      }

      await this.logsService.createLog({
        taskId: task.id,
        executedAt,
        status: 'failed',
        retryCount,
        httpStatus: result.httpStatus,
        durationMs: result.durationMs,
        message: result.message,
      });

      await this.taskRepository.update(task.id, {
        lastRunStatus: 'failed',
        lastRunAt: executedAt,
        nextRunAt,
      });

      this.logger.error(
        { taskId: task.id, attempt: retryCount, durationMs: result.durationMs },
        'Task execution failed after exhausting retries',
      );

      throw new UnrecoverableError(result.message);
    } finally {
      await this.taskLockService.release(taskId, lockToken);
    }
  }
}
