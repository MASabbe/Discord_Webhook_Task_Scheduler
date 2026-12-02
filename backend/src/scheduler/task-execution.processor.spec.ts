import { ConfigService } from '@nestjs/config';
import { Job, UnrecoverableError } from 'bullmq';
import { Repository } from 'typeorm';
import { EnvironmentVariables } from '../config/env.validation';
import { DiscordService } from '../discord/discord.service';
import { LogsService } from '../logs/logs.service';
import { Task } from '../tasks/entities/task.entity';
import { TaskExecutionJobData } from './scheduler.service';
import { TaskExecutionProcessor } from './task-execution.processor';
import { TaskLockService } from './task-lock.service';
import { TaskExecutionRetryableError } from './utils/retry-backoff.util';

describe('TaskExecutionProcessor', () => {
  const makeTask = (overrides: Partial<Task> = {}): Task => ({
    id: '11111111-1111-4111-8111-111111111111',
    name: 'Alert Task',
    description: null,
    schedule: '* * * * *',
    timezone: 'UTC',
    webhookUrl: 'https://discord.com/api/webhooks/123456/secretToken',
    payload: { content: 'Alert!' },
    maxRetry: 2,
    retryDelaySeconds: 30,
    status: 'active',
    lastRunStatus: null,
    lastRunAt: null,
    nextRunAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  });

  const makeJob = (taskId: string, attemptsMade = 0): Job<TaskExecutionJobData> =>
    ({
      id: 'job-1',
      data: { taskId, trigger: 'scheduled' },
      attemptsMade,
    }) as unknown as Job<TaskExecutionJobData>;

  let taskRepository: jest.Mocked<Repository<Task>>;
  let discordService: jest.Mocked<DiscordService>;
  let logsService: jest.Mocked<LogsService>;
  let lockService: jest.Mocked<TaskLockService>;
  let processor: TaskExecutionProcessor;

  beforeEach(() => {
    taskRepository = {
      findOne: jest.fn(),
      update: jest.fn().mockResolvedValue({ affected: 1 }),
    } as unknown as jest.Mocked<Repository<Task>>;

    discordService = {
      sendWebhook: jest.fn(),
    } as unknown as jest.Mocked<DiscordService>;

    logsService = {
      createLog: jest.fn().mockResolvedValue({ id: '1' }),
    } as unknown as jest.Mocked<LogsService>;

    lockService = {
      acquire: jest.fn().mockResolvedValue('lock-token-123'),
      release: jest.fn().mockResolvedValue(undefined),
    } as unknown as jest.Mocked<TaskLockService>;

    const configService = {
      get: jest.fn((key: keyof EnvironmentVariables) =>
        key === 'RETRY_MAX_DELAY_SECONDS' ? 3600 : undefined,
      ),
    } as unknown as ConfigService<EnvironmentVariables, true>;

    processor = new TaskExecutionProcessor(
      taskRepository,
      discordService,
      logsService,
      lockService,
      configService,
    );
  });

  it('aborts silently when task is missing or paused', async () => {
    taskRepository.findOne.mockResolvedValueOnce(null);
    await processor.process(makeJob('missing-id', 0));
    expect(discordService.sendWebhook).not.toHaveBeenCalled();

    taskRepository.findOne.mockResolvedValueOnce(makeTask({ status: 'paused' }));
    await processor.process(makeJob('11111111-1111-4111-8111-111111111111', 0));
    expect(discordService.sendWebhook).not.toHaveBeenCalled();
  });

  it('skips execution when another attempt already holds the overlap lock', async () => {
    taskRepository.findOne.mockResolvedValue(makeTask());
    lockService.acquire.mockResolvedValue(null);

    await processor.process(makeJob('11111111-1111-4111-8111-111111111111', 0));

    expect(discordService.sendWebhook).not.toHaveBeenCalled();
    expect(lockService.release).not.toHaveBeenCalled();
  });

  it('logs success, updates task lastRunStatus=success, and releases lock on 2xx', async () => {
    const task = makeTask({ lastRunStatus: 'failed' });
    taskRepository.findOne.mockResolvedValue(task);
    discordService.sendWebhook.mockResolvedValue({
      ok: true,
      httpStatus: 204,
      durationMs: 120,
      message: 'Discord webhook delivered successfully (HTTP 204)',
      retryAfterSeconds: null,
    });

    await processor.process(makeJob(task.id, 0));

    expect(logsService.createLog).toHaveBeenCalledWith(
      expect.objectContaining({
        taskId: task.id,
        status: 'success',
        retryCount: 0,
        httpStatus: 204,
        durationMs: 120,
      }),
    );
    // Verifies recovery from previously 'failed' back to 'success'
    expect(taskRepository.update).toHaveBeenCalledWith(
      task.id,
      expect.objectContaining({
        lastRunStatus: 'success',
        lastRunAt: expect.any(Date),
        nextRunAt: expect.any(Date),
      }),
    );
    expect(lockService.release).toHaveBeenCalledWith(task.id, 'lock-token-123');
  });

  it('transitions retrying -> retrying -> failed across maxRetry + 1 attempts and respects 429 retry_after', async () => {
    const task = makeTask({ maxRetry: 2, retryDelaySeconds: 30 });
    taskRepository.findOne.mockResolvedValue(task);

    // Attempt 0 (retryCount=0): 429 with retry_after=90s -> retrying, delayMs=90000
    discordService.sendWebhook.mockResolvedValueOnce({
      ok: false,
      httpStatus: 429,
      durationMs: 80,
      message: 'Discord rate limited (HTTP 429, retry_after=90s)',
      retryAfterSeconds: 90,
    });

    let thrownErr: unknown;
    try {
      await processor.process(makeJob(task.id, 0));
    } catch (e) {
      thrownErr = e;
    }
    expect(thrownErr).toBeInstanceOf(TaskExecutionRetryableError);
    expect((thrownErr as TaskExecutionRetryableError).delayMs).toBe(90_000);
    expect(logsService.createLog).toHaveBeenLastCalledWith(
      expect.objectContaining({ status: 'retrying', retryCount: 0, httpStatus: 429 }),
    );
    expect(taskRepository.update).not.toHaveBeenCalled();
    expect(lockService.release).toHaveBeenCalledTimes(1);

    // Attempt 1 (retryCount=1): 500 -> retrying, exponential delayMs = 30 * 2^1 = 60000
    discordService.sendWebhook.mockResolvedValueOnce({
      ok: false,
      httpStatus: 500,
      durationMs: 95,
      message: 'Discord webhook failed (HTTP 500)',
      retryAfterSeconds: null,
    });

    try {
      await processor.process(makeJob(task.id, 1));
    } catch (e) {
      thrownErr = e;
    }
    expect(thrownErr).toBeInstanceOf(TaskExecutionRetryableError);
    expect((thrownErr as TaskExecutionRetryableError).delayMs).toBe(60_000);
    expect(logsService.createLog).toHaveBeenLastCalledWith(
      expect.objectContaining({ status: 'retrying', retryCount: 1, httpStatus: 500 }),
    );

    // Attempt 2 (retryCount=2 === maxRetry): final failure -> failed, updates task lastRunStatus='failed'
    discordService.sendWebhook.mockResolvedValueOnce({
      ok: false,
      httpStatus: 503,
      durationMs: 110,
      message: 'Discord webhook failed (HTTP 503)',
      retryAfterSeconds: null,
    });

    await expect(processor.process(makeJob(task.id, 2))).rejects.toThrow(UnrecoverableError);
    expect(logsService.createLog).toHaveBeenLastCalledWith(
      expect.objectContaining({ status: 'failed', retryCount: 2, httpStatus: 503 }),
    );
    expect(taskRepository.update).toHaveBeenCalledWith(
      task.id,
      expect.objectContaining({ lastRunStatus: 'failed' }),
    );
    expect(lockService.release).toHaveBeenCalledTimes(3);
  });

  it('does not retry when maxRetry is 0 (total attempts = 1)', async () => {
    const task = makeTask({ maxRetry: 0 });
    taskRepository.findOne.mockResolvedValue(task);
    discordService.sendWebhook.mockResolvedValue({
      ok: false,
      httpStatus: 500,
      durationMs: 50,
      message: 'Server error',
      retryAfterSeconds: null,
    });

    await expect(processor.process(makeJob(task.id, 0))).rejects.toThrow(UnrecoverableError);
    expect(logsService.createLog).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'failed', retryCount: 0 }),
    );
    expect(taskRepository.update).toHaveBeenCalledWith(
      task.id,
      expect.objectContaining({ lastRunStatus: 'failed' }),
    );
  });
});
