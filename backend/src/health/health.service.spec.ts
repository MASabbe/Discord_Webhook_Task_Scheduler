import { ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { EnvironmentVariables } from '../config/env.validation';
import { HealthService } from './health.service';

describe('HealthService', () => {
  let dataSource: jest.Mocked<DataSource>;
  let service: HealthService;
  let mockRedis: { status: string; connect: jest.Mock; ping: jest.Mock; quit: jest.Mock; disconnect: jest.Mock };

  beforeEach(() => {
    dataSource = {
      query: jest.fn(),
    } as unknown as jest.Mocked<DataSource>;

    const configService = {
      get: jest.fn((key: keyof EnvironmentVariables) => {
        if (key === 'REDIS_HOST') return 'localhost';
        if (key === 'REDIS_PORT') return 6379;
        return undefined;
      }),
    } as unknown as ConfigService<EnvironmentVariables, true>;

    service = new HealthService(dataSource, configService);
    mockRedis = {
      status: 'ready',
      connect: jest.fn().mockResolvedValue(undefined),
      ping: jest.fn().mockResolvedValue('PONG'),
      quit: jest.fn().mockResolvedValue('OK'),
      disconnect: jest.fn(),
    };
    // Replace internal Redis instance to keep unit test completely offline.
    (service as unknown as { redis: typeof mockRedis }).redis = mockRedis;
  });

  afterEach(async () => {
    await service.onModuleDestroy();
  });

  it('returns status ok when both Postgres and Redis respond', async () => {
    dataSource.query.mockResolvedValueOnce([{ '?column?': 1 }]);
    const result = await service.check();
    expect(result.status).toBe('ok');
    expect(result.checks).toEqual({ database: 'up', redis: 'up' });
  });

  it('throws 503 ServiceUnavailableException when database or redis is down', async () => {
    dataSource.query.mockRejectedValueOnce(new Error('ECONNREFUSED'));
    await expect(service.check()).rejects.toThrow(ServiceUnavailableException);

    dataSource.query.mockResolvedValueOnce([{ '?column?': 1 }]);
    mockRedis.ping.mockRejectedValueOnce(new Error('Redis down'));
    await expect(service.check()).rejects.toThrow(ServiceUnavailableException);
  });
});
