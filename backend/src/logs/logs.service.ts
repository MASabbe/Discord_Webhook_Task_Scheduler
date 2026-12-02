import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Task } from '../tasks/entities/task.entity';
import { QueryLogsDto, QueryTaskLogsDto } from './dto/query-logs.dto';
import { TaskLog, TaskLogStatus } from './entities/task-log.entity';

const MAX_LOG_MESSAGE_LENGTH = 1000;

export interface CreateTaskLogInput {
  taskId: string;
  executedAt: Date;
  status: TaskLogStatus;
  retryCount: number;
  httpStatus: number | null;
  durationMs: number | null;
  message: string;
}

export interface TaskLogResponse {
  id: string;
  taskId: string;
  taskName?: string;
  executedAt: Date;
  status: TaskLogStatus;
  retryCount: number;
  httpStatus: number | null;
  durationMs: number | null;
  message: string;
  createdAt: Date;
}

export interface PaginatedLogsResponse {
  data: TaskLogResponse[];
  meta: {
    page: number;
    limit: number;
    total: number;
  };
}

@Injectable()
export class LogsService {
  constructor(
    @InjectRepository(TaskLog)
    private readonly logRepository: Repository<TaskLog>,
    @InjectRepository(Task)
    private readonly taskRepository: Repository<Task>,
  ) {}

  async createLog(input: CreateTaskLogInput): Promise<TaskLog> {
    const truncatedMessage =
      input.message.length > MAX_LOG_MESSAGE_LENGTH
        ? `${input.message.slice(0, MAX_LOG_MESSAGE_LENGTH - 3)}...`
        : input.message;

    const entity = this.logRepository.create({
      taskId: input.taskId,
      executedAt: input.executedAt,
      status: input.status,
      retryCount: input.retryCount,
      httpStatus: input.httpStatus,
      durationMs: input.durationMs,
      message: truncatedMessage,
    });

    return this.logRepository.save(entity);
  }

  async findAll(query: QueryLogsDto): Promise<PaginatedLogsResponse> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const qb = this.logRepository
      .createQueryBuilder('log')
      .leftJoin('log.task', 'task')
      .addSelect(['task.id', 'task.name']);

    if (query.taskId) {
      qb.andWhere('log.taskId = :taskId', { taskId: query.taskId });
    }

    if (query.status) {
      qb.andWhere('log.status = :status', { status: query.status });
    }

    if (query.from) {
      qb.andWhere('log.executedAt >= :from', { from: new Date(query.from) });
    }

    if (query.to) {
      qb.andWhere('log.executedAt <= :to', { to: new Date(query.to) });
    }

    qb.orderBy('log.createdAt', 'DESC')
      .addOrderBy('log.id', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [logs, total] = await qb.getManyAndCount();

    return {
      data: logs.map((log) => this.toResponse(log)),
      meta: {
        page,
        limit,
        total,
      },
    };
  }

  async findByTask(taskId: string, query: QueryTaskLogsDto): Promise<PaginatedLogsResponse> {
    const exists = await this.taskRepository.existsBy({ id: taskId });
    if (!exists) {
      throw new NotFoundException(`Task with id "${taskId}" not found`);
    }

    return this.findAll({
      page: query.page,
      limit: query.limit,
      status: query.status,
      taskId,
    });
  }

  private toResponse(log: TaskLog): TaskLogResponse {
    return {
      id: log.id,
      taskId: log.taskId,
      ...(log.task ? { taskName: log.task.name } : {}),
      executedAt: log.executedAt,
      status: log.status,
      retryCount: log.retryCount,
      httpStatus: log.httpStatus,
      durationMs: log.durationMs,
      message: log.message,
      createdAt: log.createdAt,
    };
  }
}
