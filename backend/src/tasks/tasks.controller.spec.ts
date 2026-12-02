import { INestApplication, NotFoundException, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { HttpExceptionFilter } from '../common/filters/http-exception.filter';
import { TasksController } from './tasks.controller';
import { TaskResponse, TasksService } from './tasks.service';

describe('TasksController (HTTP & ValidationPipe)', () => {
  let app: INestApplication;
  let tasksService: jest.Mocked<TasksService>;

  const taskId = '11111111-1111-4111-8111-111111111111';
  const sampleResponse: TaskResponse = {
    id: taskId,
    name: 'Ping Bot',
    description: null,
    schedule: '*/5 * * * *',
    timezone: 'UTC',
    webhookUrl: 'https://discord.com/api/webhooks/123456/••••',
    payload: { content: 'Ping!' },
    maxRetry: 3,
    retryDelaySeconds: 30,
    status: 'active',
    lastRunStatus: null,
    lastRunAt: null,
    nextRunAt: new Date('2026-12-02T15:00:00.000Z'),
    createdAt: new Date('2026-12-02T14:00:00.000Z'),
    updatedAt: new Date('2026-12-02T14:00:00.000Z'),
  };

  beforeAll(async () => {
    tasksService = {
      create: jest.fn().mockResolvedValue(sampleResponse),
      findAll: jest.fn().mockResolvedValue({
        data: [sampleResponse],
        meta: { page: 1, limit: 20, total: 1 },
      }),
      findOne: jest.fn().mockResolvedValue(sampleResponse),
      update: jest.fn().mockResolvedValue(sampleResponse),
      remove: jest.fn().mockResolvedValue(undefined),
      pause: jest.fn().mockResolvedValue({ ...sampleResponse, status: 'paused', nextRunAt: null }),
      resume: jest.fn().mockResolvedValue(sampleResponse),
      triggerRun: jest.fn().mockResolvedValue({ message: 'Task execution queued', taskId }),
    } as unknown as jest.Mocked<TasksService>;

    const moduleRef = await Test.createTestingModule({
      controllers: [TasksController],
      providers: [{ provide: TasksService, useValue: tasksService }],
    }).compile();

    app = moduleRef.createNestApplication();
    app.useGlobalFilters(new HttpExceptionFilter());
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    );
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('POST /tasks returns 201 for a valid task DTO', async () => {
    await request(app.getHttpServer())
      .post('/tasks')
      .send({
        name: 'Ping Bot',
        schedule: '*/5 * * * *',
        timezone: 'Asia/Jakarta',
        webhookUrl: 'https://discord.com/api/webhooks/123456789/validToken_123',
        payload: { content: 'Ping!' },
        maxRetry: 3,
        retryDelaySeconds: 30,
      })
      .expect(201);
  });

  it('POST /tasks returns 400 for invalid cron, non-Discord URL, or unknown fields', async () => {
    const res = await request(app.getHttpServer())
      .post('/tasks')
      .send({
        name: 'Bad Task',
        schedule: 'invalid cron',
        webhookUrl: 'http://localhost:8080/steal',
        payload: {},
        unexpectedField: true,
      })
      .expect(400);

    expect(res.body.statusCode).toBe(400);
    expect(Array.isArray(res.body.details)).toBe(true);
    expect(res.body.details.length).toBeGreaterThanOrEqual(3);
  });

  it('GET /tasks returns paginated list', async () => {
    const res = await request(app.getHttpServer()).get('/tasks?page=1&limit=20').expect(200);
    expect(res.body.meta.total).toBe(1);
    expect(res.body.data).toHaveLength(1);
  });

  it('GET /tasks/:id rejects non-UUID with 400 and forwards 404 when missing', async () => {
    await request(app.getHttpServer()).get('/tasks/not-a-uuid').expect(400);

    tasksService.findOne.mockRejectedValueOnce(new NotFoundException('Not found'));
    await request(app.getHttpServer()).get(`/tasks/${taskId}`).expect(404);
  });

  it('PATCH /tasks/:id accepts partial update without webhookUrl', async () => {
    await request(app.getHttpServer())
      .patch(`/tasks/${taskId}`)
      .send({ name: 'Renamed', webhookUrl: '' })
      .expect(200);
  });

  it('DELETE /tasks/:id returns 204', async () => {
    await request(app.getHttpServer()).delete(`/tasks/${taskId}`).expect(204);
  });

  it('POST /tasks/:id/pause, /resume, and /run return 200, 200, and 202', async () => {
    await request(app.getHttpServer()).post(`/tasks/${taskId}/pause`).expect(200);
    await request(app.getHttpServer()).post(`/tasks/${taskId}/resume`).expect(200);
    await request(app.getHttpServer()).post(`/tasks/${taskId}/run`).expect(202);
  });
});
