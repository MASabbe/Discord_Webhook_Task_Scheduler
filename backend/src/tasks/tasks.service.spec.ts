import { ConflictException, NotFoundException } from '@nestjs/common';
import { Repository } from 'typeorm';
import { Task } from './entities/task.entity';
import { TaskSchedulerPort } from './interfaces/task-scheduler.port';
import { TasksService } from './tasks.service';

describe('TasksService', () => {
  const validWebhook = 'https://discord.com/api/webhooks/123456789012345678/secretToken_abc';
  const maskedWebhook = 'https://discord.com/api/webhooks/123456789012345678/••••';

  const makeTask = (overrides: Partial<Task> = {}): Task => ({
    id: '11111111-1111-4111-8111-111111111111',
    name: 'Daily Standup',
    description: 'Standup reminder',
    schedule: '0 9 * * 1-5',
    timezone: 'UTC',
    webhookUrl: validWebhook,
    payload: { content: 'Hello team!' },
    maxRetry: 3,
    retryDelaySeconds: 30,
    status: 'active',
    lastRunStatus: null,
    lastRunAt: null,
    nextRunAt: new Date('2026-12-03T09:00:00.000Z'),
    createdAt: new Date('2026-12-02T00:00:00.000Z'),
    updatedAt: new Date('2026-12-02T00:00:00.000Z'),
    ...overrides,
  });

  let taskRepository: jest.Mocked<Repository<Task>>;
  let scheduler: jest.Mocked<TaskSchedulerPort>;
  let service: TasksService;

  beforeEach(() => {
    const queryBuilder = {
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getManyAndCount: jest.fn().mockResolvedValue([[makeTask()], 1]),
    };

    taskRepository = {
      create: jest.fn((input) => ({ ...makeTask(), ...input }) as Task),
      save: jest.fn(async (entity) => entity as Task),
      findOne: jest.fn(),
      remove: jest.fn(async (entity) => entity as Task),
      createQueryBuilder: jest.fn().mockReturnValue(queryBuilder),
    } as unknown as jest.Mocked<Repository<Task>>;

    scheduler = {
      syncTask: jest.fn().mockResolvedValue(undefined),
      removeTask: jest.fn().mockResolvedValue(undefined),
      triggerManualRun: jest.fn().mockResolvedValue(undefined),
    };

    service = new TasksService(taskRepository, scheduler);
  });

  it('creates an active task, calculates nextRunAt, syncs scheduler, and masks webhookUrl', async () => {
    const result = await service.create({
      name: '  Daily Standup  ',
      schedule: '0 9 * * 1-5',
      webhookUrl: validWebhook,
      payload: { content: 'Hello!' },
    });

    expect(taskRepository.save).toHaveBeenCalledTimes(1);
    expect(scheduler.syncTask).toHaveBeenCalledTimes(1);
    expect(result.name).toBe('Daily Standup');
    expect(result.status).toBe('active');
    expect(result.nextRunAt).toBeInstanceOf(Date);
    expect(result.webhookUrl).toBe(maskedWebhook);
  });

  it('creates a paused task with null nextRunAt', async () => {
    const result = await service.create({
      name: 'Paused Task',
      schedule: '*/5 * * * *',
      webhookUrl: validWebhook,
      payload: { content: 'Paused' },
      status: 'paused',
    });

    expect(result.status).toBe('paused');
    expect(result.nextRunAt).toBeNull();
  });

  it('lists tasks with pagination and filters (status, lastRunStatus, search)', async () => {
    const qb = taskRepository.createQueryBuilder('task');
    const result = await service.findAll({
      page: 2,
      limit: 10,
      status: 'active',
      lastRunStatus: 'never',
      search: 'Standup',
    });

    expect(qb.andWhere).toHaveBeenCalledWith('task.status = :status', { status: 'active' });
    expect(qb.andWhere).toHaveBeenCalledWith('task.last_run_status IS NULL');
    expect(qb.skip).toHaveBeenCalledWith(10);
    expect(qb.take).toHaveBeenCalledWith(10);
    expect(result.data).toHaveLength(1);
    expect(result.data[0].webhookUrl).toBe(maskedWebhook);
    expect(result.meta).toEqual({ page: 2, limit: 10, total: 1 });
  });

  it('returns one task with masked webhookUrl or throws NotFoundException', async () => {
    taskRepository.findOne.mockResolvedValueOnce(makeTask());
    const found = await service.findOne('11111111-1111-4111-8111-111111111111');
    expect(found.webhookUrl).toBe(maskedWebhook);

    taskRepository.findOne.mockResolvedValueOnce(null);
    await expect(service.findOne('22222222-2222-4222-8222-222222222222')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('updates partial fields, retains existing webhookUrl when omitted, and resyncs scheduler', async () => {
    const existing = makeTask();
    taskRepository.findOne.mockResolvedValue(existing);

    const updated = await service.update(existing.id, {
      name: 'Updated Name',
      schedule: '*/10 * * * *',
      maxRetry: 5,
    });

    expect(existing.webhookUrl).toBe(validWebhook);
    expect(updated.name).toBe('Updated Name');
    expect(updated.maxRetry).toBe(5);
    expect(updated.webhookUrl).toBe(maskedWebhook);
    expect(scheduler.syncTask).toHaveBeenCalledWith(existing);
  });

  it('deletes a task and removes its scheduler entry', async () => {
    const existing = makeTask();
    taskRepository.findOne.mockResolvedValue(existing);

    await service.remove(existing.id);

    expect(scheduler.removeTask).toHaveBeenCalledWith(existing.id);
    expect(taskRepository.remove).toHaveBeenCalledWith(existing);
  });

  it('pauses a task, clears nextRunAt, and removes its scheduler entry', async () => {
    const existing = makeTask({ status: 'active' });
    taskRepository.findOne.mockResolvedValue(existing);

    const paused = await service.pause(existing.id);

    expect(paused.status).toBe('paused');
    expect(paused.nextRunAt).toBeNull();
    expect(scheduler.removeTask).toHaveBeenCalledWith(existing.id);
  });

  it('resumes a paused task, computes nextRunAt, and syncs scheduler', async () => {
    const existing = makeTask({ status: 'paused', nextRunAt: null });
    taskRepository.findOne.mockResolvedValue(existing);

    const resumed = await service.resume(existing.id);

    expect(resumed.status).toBe('active');
    expect(resumed.nextRunAt).toBeInstanceOf(Date);
    expect(scheduler.syncTask).toHaveBeenCalledWith(existing);
  });

  it('triggers manual run for active task and throws 409 Conflict for paused task', async () => {
    const active = makeTask({ status: 'active' });
    taskRepository.findOne.mockResolvedValueOnce(active);

    const res = await service.triggerRun(active.id);
    expect(res).toEqual({ message: 'Task execution queued', taskId: active.id });
    expect(scheduler.triggerManualRun).toHaveBeenCalledWith(active);

    const paused = makeTask({ status: 'paused' });
    taskRepository.findOne.mockResolvedValueOnce(paused);
    await expect(service.triggerRun(paused.id)).rejects.toThrow(ConflictException);
  });
});
