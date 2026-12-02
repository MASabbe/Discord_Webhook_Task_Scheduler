import { ConfigService } from '@nestjs/config';
import { EnvironmentVariables } from '../config/env.validation';
import { TaskLockService } from './task-lock.service';

describe('TaskLockService', () => {
  let service: TaskLockService;
  let mockRedis: {
    status: string;
    connect: jest.Mock;
    set: jest.Mock;
    eval: jest.Mock;
    quit: jest.Mock;
    disconnect: jest.Mock;
  };

  beforeEach(() => {
    const configService = {
      get: jest.fn((key: keyof EnvironmentVariables) => {
        if (key === 'DISCORD_REQUEST_TIMEOUT_MS') return 10000;
        if (key === 'REDIS_HOST') return 'localhost';
        if (key === 'REDIS_PORT') return 6379;
        return undefined;
      }),
    } as unknown as ConfigService<EnvironmentVariables, true>;

    service = new TaskLockService(configService);
    mockRedis = {
      status: 'ready',
      connect: jest.fn().mockResolvedValue(undefined),
      set: jest.fn(),
      eval: jest.fn().mockResolvedValue(1),
      quit: jest.fn().mockResolvedValue('OK'),
      disconnect: jest.fn(),
    };
    (service as unknown as { redis: typeof mockRedis }).redis = mockRedis;
  });

  afterEach(async () => {
    await service.onModuleDestroy();
  });

  it('acquires a lock token when key is free and returns null when already locked', async () => {
    mockRedis.set.mockResolvedValueOnce('OK');
    const token = await service.acquire('task-1');
    expect(typeof token).toBe('string');
    expect(mockRedis.set).toHaveBeenCalledWith(
      'lock:task:task-1',
      token,
      'PX',
      30000,
      'NX',
    );

    mockRedis.set.mockResolvedValueOnce(null);
    const blocked = await service.acquire('task-1');
    expect(blocked).toBeNull();
  });

  it('releases the lock atomically via Lua script', async () => {
    await service.release('task-1', 'my-token');
    expect(mockRedis.eval).toHaveBeenCalledWith(
      expect.stringContaining('redis.call("del"'),
      1,
      'lock:task:task-1',
      'my-token',
    );
  });
});
