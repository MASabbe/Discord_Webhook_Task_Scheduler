import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Queue } from 'bullmq';
import { Repository } from 'typeorm';
import { EnvironmentVariables } from '../config/env.validation';
import { Task } from '../tasks/entities/task.entity';
import { TaskSchedulerPort } from '../tasks/interfaces/task-scheduler.port';
import { computeNextRunAt } from '../tasks/utils/cron.util';
import {
  DISCORD_CUSTOM_BACKOFF,
  TASK_EXECUTION_JOB,
  TASK_EXECUTION_QUEUE,
} from './scheduler.constants';

export interface TaskExecutionJobData {
  taskId: string;
  trigger: 'scheduled' | 'manual';
}

@Injectable()
export class SchedulerService
  implements TaskSchedulerPort, OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(SchedulerService.name);

  constructor(
    @InjectQueue(TASK_EXECUTION_QUEUE)
    private readonly queue: Queue<TaskExecutionJobData>,
    @InjectRepository(Task)
    private readonly taskRepository: Repository<Task>,
    private readonly configService: ConfigService<EnvironmentVariables, true>,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    if (this.configService.get('NODE_ENV', { infer: true }) === 'test') {
      return;
    }

    try {
      await this.reconcileSchedules();
    } catch (error: unknown) {
      this.logger.error({ err: error }, 'Failed to reconcile task schedules on boot');
    }
  }

  async onModuleDestroy(): Promise<void> {
    try {
      await this.queue.close();
    } catch {
      // Ignore shutdown errors if Redis was never connected.
    }
  }

  async syncTask(task: Task): Promise<void> {
    if (task.status !== 'active') {
      await this.removeTask(task.id);
      return;
    }

    await this.queue.upsertJobScheduler(
      task.id,
      {
        pattern: task.schedule,
        tz: task.timezone,
      },
      {
        name: TASK_EXECUTION_JOB,
        data: {
          taskId: task.id,
          trigger: 'scheduled',
        },
        opts: {
          attempts: task.maxRetry + 1,
          backoff: {
            type: DISCORD_CUSTOM_BACKOFF,
          },
          removeOnComplete: { count: 200 },
          removeOnFail: { count: 200 },
        },
      },
    );

    this.logger.log(
      { taskId: task.id, schedule: task.schedule, timezone: task.timezone },
      'Synced job scheduler for active task',
    );
  }

  async removeTask(taskId: string): Promise<void> {
    await this.queue.removeJobScheduler(taskId);
    this.logger.log({ taskId }, 'Removed job scheduler for task');
  }

  async triggerManualRun(task: Task): Promise<void> {
    await this.queue.add(
      TASK_EXECUTION_JOB,
      {
        taskId: task.id,
        trigger: 'manual',
      },
      {
        attempts: task.maxRetry + 1,
        backoff: {
          type: DISCORD_CUSTOM_BACKOFF,
        },
        removeOnComplete: { count: 200 },
        removeOnFail: { count: 200 },
      },
    );

    this.logger.log({ taskId: task.id }, 'Queued manual task execution');
  }

  async reconcileSchedules(): Promise<{ registered: number; removed: number }> {
    const activeTasks = await this.taskRepository.find({
      where: { status: 'active' },
    });
    const activeTaskIds = new Set(activeTasks.map((task) => task.id));

    const existingSchedulers = await this.queue.getJobSchedulers();
    let removed = 0;

    for (const scheduler of existingSchedulers) {
      const schedulerId = scheduler.key;
      if (schedulerId && !activeTaskIds.has(schedulerId)) {
        await this.queue.removeJobScheduler(schedulerId);
        removed += 1;
      }
    }

    for (const task of activeTasks) {
      await this.syncTask(task);
      if (!task.nextRunAt) {
        task.nextRunAt = computeNextRunAt(task.schedule, task.timezone);
        await this.taskRepository.save(task);
      }
    }

    this.logger.log(
      { registered: activeTasks.length, removed },
      'Completed boot schedule reconciliation',
    );

    return {
      registered: activeTasks.length,
      removed,
    };
  }
}
