import { Repository } from 'typeorm';
import { TaskLog } from '../logs/entities/task-log.entity';
import { Task } from '../tasks/entities/task.entity';
import { DashboardService } from './dashboard.service';

describe('DashboardService', () => {
  let taskRepository: jest.Mocked<Repository<Task>>;
  let logRepository: jest.Mocked<Repository<TaskLog>>;
  let service: DashboardService;

  beforeEach(() => {
    const taskQb = {
      select: jest.fn().mockReturnThis(),
      addSelect: jest.fn().mockReturnThis(),
      getRawOne: jest.fn().mockResolvedValue({
        total_tasks: '12',
        active_tasks: '9',
        paused_tasks: '3',
        failed_tasks: '2',
      }),
    };

    const now = new Date();
    const currentHourIso = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), now.getUTCHours()),
    ).toISOString();

    const last24hQb = {
      select: jest.fn().mockReturnThis(),
      addSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      groupBy: jest.fn().mockReturnThis(),
      getRawMany: jest.fn().mockResolvedValue([
        { status: 'success', count: '95' },
        { status: 'failed', count: '5' },
        { status: 'retrying', count: '4' },
      ]),
    };

    const seriesQb = {
      select: jest.fn().mockReturnThis(),
      addSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      groupBy: jest.fn().mockReturnThis(),
      addGroupBy: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      getRawMany: jest
        .fn()
        .mockResolvedValue([{ bucket: currentHourIso, status: 'success', count: '12' }]),
    };

    const failuresQb = {
      innerJoin: jest.fn().mockReturnThis(),
      addSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      addOrderBy: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue([
        {
          taskId: '11111111-1111-4111-8111-111111111111',
          task: { name: 'Broken Webhook' },
          message: 'HTTP 404 Unknown Webhook',
          executedAt: now,
        },
      ]),
    };

    taskRepository = {
      createQueryBuilder: jest.fn().mockReturnValue(taskQb),
    } as unknown as jest.Mocked<Repository<Task>>;

    logRepository = {
      createQueryBuilder: jest
        .fn()
        .mockReturnValueOnce(last24hQb)
        .mockReturnValueOnce(seriesQb)
        .mockReturnValueOnce(failuresQb),
    } as unknown as jest.Mocked<Repository<TaskLog>>;

    service = new DashboardService(taskRepository, logRepository);
  });

  it('aggregates task counts, successRate, 24h series buckets, and recentFailures', async () => {
    const summary = await service.getSummary('24h');

    expect(summary.totalTasks).toBe(12);
    expect(summary.activeTasks).toBe(9);
    expect(summary.pausedTasks).toBe(3);
    expect(summary.failedTasks).toBe(2);
    expect(summary.executionsLast24h).toEqual({ success: 95, failed: 5, retrying: 4 });
    expect(summary.successRate).toBe(0.95);
    expect(summary.executionsSeries).toHaveLength(24);
    expect(summary.executionsSeries[23].success).toBe(12);
    expect(summary.recentFailures).toHaveLength(1);
    expect(summary.recentFailures[0].taskName).toBe('Broken Webhook');
  });

  it('produces 7 daily buckets when range=7d', async () => {
    const summary = await service.getSummary('7d');
    expect(summary.executionsSeries).toHaveLength(7);
  });
});
