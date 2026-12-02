import { ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';
import { Repository } from 'typeorm';
import { EnvironmentVariables } from '../config/env.validation';
import { Task } from '../tasks/entities/task.entity';
import {
  DISCORD_CUSTOM_BACKOFF,
  TASK_EXECUTION_JOB,
} from './scheduler.constants';
import { SchedulerService, TaskExecutionJobData } from './scheduler.service';

describe('SchedulerService', () => {
  const makeTask = (overrides: Partial<Task> = {}): Task => ({
    id: '11111111-1111-4111-8111-111111111111',
    name: 'Heartbeat',
    description: null,
    schedule: '*/5 * * * *',
    timezone: 'Asia/Jakarta',
    webhookUrl: 'https://discord.com/api/webhooks/123456/token_abc',
    payload: { content: 'alive' },
    maxRetry: 3,
    retryDelaySeconds: 30,
    status: 'active',
    lastRunStatus: null,
    lastRunAt: null,
    nextRunAt: new Date(),
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  });

  let queue: jest.Mocked<Queue<TaskExecutionJobData>>;
  let taskRepository: jest.Mocked<Repository<Task>>;
  let service: SchedulerService;

  beforeEach(() => {
    queue = {
      upsertJobScheduler: jest.fn().mockResolvedValue(undefined),
      removeJobScheduler: jest.fn().mockResolvedValue(true),
      getJobSchedulers: jest.fn().mockResolvedValue([]),
      add: jest.fn().mockResolvedValue({ id: 'job-1' }),
      close: jest.fn().mockResolvedValue(undefined),
    } as unknown as jest.Mocked<Queue<TaskExecutionJobData>>;

    taskRepository = {
      find: jest.fn().mockResolvedValue([]),
      save: jest.fn(async (entity) => entity as Task),
    } as unknown as jest.Mocked<Repository<Task>>;

    const configService = {
      get: jest.fn((key: keyof EnvironmentVariables) => (key === 'NODE_ENV' ? 'test' : undefined)),
    } as unknown as ConfigService<EnvironmentVariables, true>;

    service = new SchedulerService(queue, taskRepository, configService);
  });

  it('registers a BullMQ job scheduler for active tasks with attempts = maxRetry + 1', async () => {
    const task = makeTask({ maxRetry: 4 });
    await service.syncTask(task);

    expect(queue.upsertJobScheduler).toHaveBeenCalledWith(
      task.id,
      { pattern: task.schedule, tz: task.timezone },
      expect.objectContaining({
        name: TASK_EXECUTION_JOB,
        data: { taskId: task.id, trigger: 'scheduled' },
        opts: expect.objectContaining({
          attempts: 5,
          backoff: { type: DISCORD_CUSTOM_BACKOFF },
        }),
      }),
    );
  });

  it('removes the job scheduler when syncing a paused task', async () => {
    const task = makeTask({ status: 'paused' });
    await service.syncTask(task);

    expect(queue.upsertJobScheduler).not.toHaveBeenCalled();
    expect(queue.removeJobScheduler).toHaveBeenCalledWith(task.id);
  });

  it('queues a manual one-off run with attempts = maxRetry + 1', async () => {
    const task = makeTask({ maxRetry: 2 });
    await service.triggerManualRun(task);

    expect(queue.add).toHaveBeenCalledWith(
      TASK_EXECUTION_JOB,
      { taskId: task.id, trigger: 'manual' },
      expect.objectContaining({
        attempts: 3,
        backoff: { type: DISCORD_CUSTOM_BACKOFF },
      }),
    );
  });

  it('reconciles schedules on boot: registers active tasks and removes orphaned schedulers', async () => {
    const activeTask = makeTask({ id: 'active-1', nextRunAt: null });
    taskRepository.find.mockResolvedValue([activeTask]);
    queue.getJobSchedulers.mockResolvedValue([
      { key: 'active-1' },
      { key: 'deleted-or-paused-2' },
    ] as never);

    const summary = await service.reconcileSchedules();

    expect(summary).toEqual({ registered: 1, removed: 1 });
    expect(queue.removeJobScheduler).toHaveBeenCalledWith('deleted-or-paused-2');
    expect(queue.upsertJobScheduler).toHaveBeenCalledTimes(1);
    expect(taskRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'active-1', nextRunAt: expect.any(Date) }),
    );
  });

  it('closes the queue gracefully on module destroy', async () => {
    await service.onModuleDestroy();
    expect(queue.close).toHaveBeenCalledTimes(1);
  });
});
