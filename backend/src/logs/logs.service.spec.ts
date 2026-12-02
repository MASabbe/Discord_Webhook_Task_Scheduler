import { NotFoundException } from '@nestjs/common';
import { Repository } from 'typeorm';
import { Task } from '../tasks/entities/task.entity';
import { TaskLog } from './entities/task-log.entity';
import { LogsService } from './logs.service';

describe('LogsService', () => {
  let logRepository: jest.Mocked<Repository<TaskLog>>;
  let taskRepository: jest.Mocked<Repository<Task>>;
  let service: LogsService;

  const sampleLog: TaskLog = {
    id: '42',
    taskId: '11111111-1111-4111-8111-111111111111',
    task: { id: '11111111-1111-4111-8111-111111111111', name: 'Ping Bot' } as Task,
    executedAt: new Date('2026-12-02T12:00:00.000Z'),
    status: 'success',
    retryCount: 0,
    httpStatus: 204,
    durationMs: 110,
    message: 'Delivered',
    createdAt: new Date('2026-12-02T12:00:00.000Z'),
  };

  beforeEach(() => {
    const queryBuilder = {
      leftJoin: jest.fn().mockReturnThis(),
      addSelect: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      addOrderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getManyAndCount: jest.fn().mockResolvedValue([[sampleLog], 1]),
    };

    logRepository = {
      create: jest.fn((input) => ({ ...sampleLog, ...input }) as TaskLog),
      save: jest.fn(async (entity) => entity as TaskLog),
      createQueryBuilder: jest.fn().mockReturnValue(queryBuilder),
    } as unknown as jest.Mocked<Repository<TaskLog>>;

    taskRepository = {
      existsBy: jest.fn(),
    } as unknown as jest.Mocked<Repository<Task>>;

    service = new LogsService(logRepository, taskRepository);
  });

  it('truncates log messages longer than 1000 characters', async () => {
    const longMessage = 'x'.repeat(1500);
    const saved = await service.createLog({
      taskId: sampleLog.taskId,
      executedAt: new Date(),
      status: 'failed',
      retryCount: 3,
      httpStatus: 500,
      durationMs: 500,
      message: longMessage,
    });

    expect(saved.message.length).toBe(1000);
    expect(saved.message.endsWith('...')).toBe(true);
  });

  it('lists global logs with taskName and filter support', async () => {
    const qb = logRepository.createQueryBuilder('log');
    const res = await service.findAll({
      page: 1,
      limit: 20,
      taskId: sampleLog.taskId,
      status: 'success',
      from: '2026-12-01T00:00:00.000Z',
      to: '2026-12-03T00:00:00.000Z',
    });

    expect(qb.andWhere).toHaveBeenCalledTimes(4);
    expect(res.data[0].taskName).toBe('Ping Bot');
    expect(res.meta).toEqual({ page: 1, limit: 20, total: 1 });
  });

  it('validates task existence in findByTask and throws 404 when missing', async () => {
    taskRepository.existsBy.mockResolvedValueOnce(false);
    await expect(
      service.findByTask('22222222-2222-4222-8222-222222222222', { page: 1, limit: 20 }),
    ).rejects.toThrow(NotFoundException);

    taskRepository.existsBy.mockResolvedValueOnce(true);
    const res = await service.findByTask(sampleLog.taskId, { page: 1, limit: 20 });
    expect(res.data).toHaveLength(1);
  });
});
