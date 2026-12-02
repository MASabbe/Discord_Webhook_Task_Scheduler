import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TaskLog } from '../logs/entities/task-log.entity';
import { Task } from '../tasks/entities/task.entity';
import { DashboardRange } from './dto/dashboard-query.dto';

export interface ExecutionSeriesBucket {
  bucket: string;
  success: number;
  failed: number;
  retrying: number;
}

export interface RecentFailureItem {
  taskId: string;
  taskName: string;
  message: string;
  executedAt: Date;
}

export interface DashboardSummaryResponse {
  totalTasks: number;
  activeTasks: number;
  pausedTasks: number;
  failedTasks: number;
  executionsLast24h: {
    success: number;
    failed: number;
    retrying: number;
  };
  executionsSeries: ExecutionSeriesBucket[];
  successRate: number;
  recentFailures: RecentFailureItem[];
}

interface TaskCountsRaw {
  total_tasks: string;
  active_tasks: string;
  paused_tasks: string;
  failed_tasks: string;
}

interface StatusCountRaw {
  status: 'success' | 'failed' | 'retrying';
  count: string;
}

interface SeriesRowRaw {
  bucket: Date | string;
  status: 'success' | 'failed' | 'retrying';
  count: string;
}

@Injectable()
export class DashboardService {
  constructor(
    @InjectRepository(Task)
    private readonly taskRepository: Repository<Task>,
    @InjectRepository(TaskLog)
    private readonly logRepository: Repository<TaskLog>,
  ) {}

  async getSummary(range: DashboardRange = '24h'): Promise<DashboardSummaryResponse> {
    const now = new Date();
    const last24hStart = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const seriesUnit = range === '7d' ? 'day' : 'hour';
    const seriesStart =
      range === '7d'
        ? this.startOfUtcDay(new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000))
        : this.startOfUtcHour(new Date(now.getTime() - 23 * 60 * 60 * 1000));

    const [taskCountsRaw, last24hRows, seriesRows, recentFailureLogs] = await Promise.all([
      this.taskRepository
        .createQueryBuilder('task')
        .select('COUNT(*)', 'total_tasks')
        .addSelect(`COUNT(*) FILTER (WHERE task.status = 'active')`, 'active_tasks')
        .addSelect(`COUNT(*) FILTER (WHERE task.status = 'paused')`, 'paused_tasks')
        .addSelect(`COUNT(*) FILTER (WHERE task.last_run_status = 'failed')`, 'failed_tasks')
        .getRawOne<TaskCountsRaw>(),
      this.logRepository
        .createQueryBuilder('log')
        .select('log.status', 'status')
        .addSelect('COUNT(*)', 'count')
        .where('log.executed_at >= :since', { since: last24hStart })
        .groupBy('log.status')
        .getRawMany<StatusCountRaw>(),
      this.logRepository
        .createQueryBuilder('log')
        .select(`date_trunc('${seriesUnit}', log.executed_at AT TIME ZONE 'UTC')`, 'bucket')
        .addSelect('log.status', 'status')
        .addSelect('COUNT(*)', 'count')
        .where('log.executed_at >= :seriesStart', { seriesStart })
        .groupBy('bucket')
        .addGroupBy('log.status')
        .orderBy('bucket', 'ASC')
        .getRawMany<SeriesRowRaw>(),
      this.logRepository
        .createQueryBuilder('log')
        .innerJoin('log.task', 'task')
        .addSelect(['task.id', 'task.name'])
        .where('log.status = :status', { status: 'failed' })
        .orderBy('log.executedAt', 'DESC')
        .addOrderBy('log.id', 'DESC')
        .take(10)
        .getMany(),
    ]);

    const executionsLast24h = { success: 0, failed: 0, retrying: 0 };
    for (const row of last24hRows) {
      executionsLast24h[row.status] = Number(row.count);
    }

    const totalCompleted = executionsLast24h.success + executionsLast24h.failed;
    const successRate =
      totalCompleted > 0 ? Number((executionsLast24h.success / totalCompleted).toFixed(4)) : 0;

    const executionsSeries = this.buildSeriesBuckets(range, seriesStart, seriesRows);

    const recentFailures: RecentFailureItem[] = recentFailureLogs.map((log) => ({
      taskId: log.taskId,
      taskName: log.task?.name ?? 'Unknown Task',
      message: log.message,
      executedAt: log.executedAt,
    }));

    return {
      totalTasks: Number(taskCountsRaw?.total_tasks ?? 0),
      activeTasks: Number(taskCountsRaw?.active_tasks ?? 0),
      pausedTasks: Number(taskCountsRaw?.paused_tasks ?? 0),
      failedTasks: Number(taskCountsRaw?.failed_tasks ?? 0),
      executionsLast24h,
      executionsSeries,
      successRate,
      recentFailures,
    };
  }

  private buildSeriesBuckets(
    range: DashboardRange,
    seriesStart: Date,
    rows: SeriesRowRaw[],
  ): ExecutionSeriesBucket[] {
    const bucketCount = range === '7d' ? 7 : 24;
    const stepMs = range === '7d' ? 24 * 60 * 60 * 1000 : 60 * 60 * 1000;
    const map = new Map<string, ExecutionSeriesBucket>();

    for (let i = 0; i < bucketCount; i++) {
      const ts = new Date(seriesStart.getTime() + i * stepMs).toISOString();
      map.set(ts, { bucket: ts, success: 0, failed: 0, retrying: 0 });
    }

    for (const row of rows) {
      const normalizedDate = this.normalizeUtcBucket(row.bucket);
      const bucketEntry = map.get(normalizedDate);
      if (bucketEntry) {
        bucketEntry[row.status] = Number(row.count);
      }
    }

    return Array.from(map.values());
  }

  private normalizeUtcBucket(bucket: Date | string): string {
    if (bucket instanceof Date) {
      return bucket.toISOString();
    }
    const raw = bucket.endsWith('Z') || bucket.includes('+') ? bucket : `${bucket.replace(' ', 'T')}Z`;
    return new Date(raw).toISOString();
  }

  private startOfUtcHour(date: Date): Date {
    return new Date(
      Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), date.getUTCHours()),
    );
  }

  private startOfUtcDay(date: Date): Date {
    return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  }
}
