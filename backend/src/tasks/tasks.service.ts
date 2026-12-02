import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { maskWebhookUrl } from '../common/utils/mask-webhook.util';
import { CreateTaskDto } from './dto/create-task.dto';
import { QueryTasksDto } from './dto/query-tasks.dto';
import { UpdateTaskDto } from './dto/update-task.dto';
import { DiscordWebhookPayload, LastRunStatus, Task, TaskStatus } from './entities/task.entity';
import { TASK_SCHEDULER_PORT, TaskSchedulerPort } from './interfaces/task-scheduler.port';
import { computeNextRunAt } from './utils/cron.util';

export interface TaskResponse {
  id: string;
  name: string;
  description: string | null;
  schedule: string;
  timezone: string;
  webhookUrl: string;
  payload: DiscordWebhookPayload;
  maxRetry: number;
  retryDelaySeconds: number;
  status: TaskStatus;
  lastRunStatus: LastRunStatus;
  lastRunAt: Date | null;
  nextRunAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface PaginatedTasksResponse {
  data: TaskResponse[];
  meta: {
    page: number;
    limit: number;
    total: number;
  };
}

@Injectable()
export class TasksService {
  constructor(
    @InjectRepository(Task)
    private readonly taskRepository: Repository<Task>,
    @Optional()
    @Inject(TASK_SCHEDULER_PORT)
    private readonly scheduler?: TaskSchedulerPort,
  ) {}

  async create(dto: CreateTaskDto): Promise<TaskResponse> {
    const status: TaskStatus = dto.status ?? 'active';
    const timezone = dto.timezone ?? 'UTC';
    const schedule = dto.schedule.trim();
    const nextRunAt = status === 'active' ? computeNextRunAt(schedule, timezone) : null;

    const entity = this.taskRepository.create({
      name: dto.name.trim(),
      description: dto.description ?? null,
      schedule,
      timezone,
      webhookUrl: dto.webhookUrl,
      payload: dto.payload,
      maxRetry: dto.maxRetry ?? 3,
      retryDelaySeconds: dto.retryDelaySeconds ?? 30,
      status,
      lastRunStatus: null,
      lastRunAt: null,
      nextRunAt,
    });

    const saved = await this.taskRepository.save(entity);

    if (this.scheduler) {
      await this.scheduler.syncTask(saved);
    }

    return this.toResponse(saved);
  }

  async findAll(query: QueryTasksDto): Promise<PaginatedTasksResponse> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const qb = this.taskRepository.createQueryBuilder('task');

    if (query.status) {
      qb.andWhere('task.status = :status', { status: query.status });
    }

    if (query.lastRunStatus === 'never') {
      qb.andWhere('task.last_run_status IS NULL');
    } else if (query.lastRunStatus) {
      qb.andWhere('task.last_run_status = :lastRunStatus', {
        lastRunStatus: query.lastRunStatus,
      });
    }

    if (query.search && query.search.trim().length > 0) {
      qb.andWhere('(task.name ILIKE :search OR COALESCE(task.description, \'\') ILIKE :search)', {
        search: `%${query.search.trim()}%`,
      });
    }

    qb.orderBy('task.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [tasks, total] = await qb.getManyAndCount();

    return {
      data: tasks.map((task) => this.toResponse(task)),
      meta: {
        page,
        limit,
        total,
      },
    };
  }

  async findOne(id: string): Promise<TaskResponse> {
    const task = await this.findEntityOrThrow(id);
    return this.toResponse(task);
  }

  async update(id: string, dto: UpdateTaskDto): Promise<TaskResponse> {
    const task = await this.findEntityOrThrow(id);

    if (dto.name !== undefined) {
      task.name = dto.name.trim();
    }
    if (dto.description !== undefined) {
      task.description = dto.description;
    }
    if (dto.schedule !== undefined) {
      task.schedule = dto.schedule.trim();
    }
    if (dto.timezone !== undefined) {
      task.timezone = dto.timezone;
    }
    if (dto.webhookUrl !== undefined) {
      task.webhookUrl = dto.webhookUrl;
    }
    if (dto.payload !== undefined) {
      task.payload = dto.payload;
    }
    if (dto.maxRetry !== undefined) {
      task.maxRetry = dto.maxRetry;
    }
    if (dto.retryDelaySeconds !== undefined) {
      task.retryDelaySeconds = dto.retryDelaySeconds;
    }
    if (dto.status !== undefined) {
      task.status = dto.status;
    }

    task.nextRunAt =
      task.status === 'active' ? computeNextRunAt(task.schedule, task.timezone) : null;

    const saved = await this.taskRepository.save(task);

    if (this.scheduler) {
      await this.scheduler.syncTask(saved);
    }

    return this.toResponse(saved);
  }

  async remove(id: string): Promise<void> {
    const task = await this.findEntityOrThrow(id);

    if (this.scheduler) {
      await this.scheduler.removeTask(task.id);
    }

    await this.taskRepository.remove(task);
  }

  async pause(id: string): Promise<TaskResponse> {
    const task = await this.findEntityOrThrow(id);

    task.status = 'paused';
    task.nextRunAt = null;
    const saved = await this.taskRepository.save(task);

    if (this.scheduler) {
      await this.scheduler.removeTask(saved.id);
    }

    return this.toResponse(saved);
  }

  async resume(id: string): Promise<TaskResponse> {
    const task = await this.findEntityOrThrow(id);

    task.status = 'active';
    task.nextRunAt = computeNextRunAt(task.schedule, task.timezone);
    const saved = await this.taskRepository.save(task);

    if (this.scheduler) {
      await this.scheduler.syncTask(saved);
    }

    return this.toResponse(saved);
  }

  async triggerRun(id: string): Promise<{ message: string; taskId: string }> {
    const task = await this.findEntityOrThrow(id);

    if (task.status === 'paused') {
      throw new ConflictException('Cannot run a paused task. Resume the task first.');
    }

    if (!this.scheduler) {
      throw new ServiceUnavailableException('Task scheduler is not initialized');
    }

    await this.scheduler.triggerManualRun(task);

    return {
      message: 'Task execution queued',
      taskId: task.id,
    };
  }

  async findEntityOrThrow(id: string): Promise<Task> {
    const task = await this.taskRepository.findOne({ where: { id } });
    if (!task) {
      throw new NotFoundException(`Task with id "${id}" not found`);
    }
    return task;
  }

  private toResponse(task: Task): TaskResponse {
    return {
      id: task.id,
      name: task.name,
      description: task.description,
      schedule: task.schedule,
      timezone: task.timezone,
      webhookUrl: maskWebhookUrl(task.webhookUrl),
      payload: task.payload,
      maxRetry: task.maxRetry,
      retryDelaySeconds: task.retryDelaySeconds,
      status: task.status,
      lastRunStatus: task.lastRunStatus,
      lastRunAt: task.lastRunAt,
      nextRunAt: task.nextRunAt,
      createdAt: task.createdAt,
      updatedAt: task.updatedAt,
    };
  }
}
