import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import Redis from 'ioredis';
import { EnvironmentVariables } from '../config/env.validation';

const RELEASE_LOCK_LUA = `
if redis.call("get", KEYS[1]) == ARGV[1] then
  return redis.call("del", KEYS[1])
else
  return 0
end
`;

@Injectable()
export class TaskLockService implements OnModuleDestroy {
  private readonly redis: Redis;
  private readonly lockTtlMs: number;

  constructor(configService: ConfigService<EnvironmentVariables, true>) {
    const discordTimeoutMs = configService.get('DISCORD_REQUEST_TIMEOUT_MS', { infer: true });
    // Ensure lock TTL comfortably exceeds HTTP request timeout + DB logging overhead.
    this.lockTtlMs = Math.max(discordTimeoutMs + 15_000, 30_000);

    this.redis = new Redis({
      host: configService.get('REDIS_HOST', { infer: true }),
      port: configService.get('REDIS_PORT', { infer: true }),
      lazyConnect: true,
      maxRetriesPerRequest: 2,
    });
    this.redis.on('error', () => undefined);
  }

  async onModuleDestroy(): Promise<void> {
    try {
      await this.redis.quit();
    } catch {
      this.redis.disconnect();
    }
  }

  async acquire(taskId: string): Promise<string | null> {
    if (this.redis.status === 'wait' || this.redis.status === 'end') {
      await this.redis.connect();
    }

    const token = randomUUID();
    const result = await this.redis.set(this.lockKey(taskId), token, 'PX', this.lockTtlMs, 'NX');
    return result === 'OK' ? token : null;
  }

  async release(taskId: string, token: string): Promise<void> {
    try {
      await this.redis.eval(RELEASE_LOCK_LUA, 1, this.lockKey(taskId), token);
    } catch {
      // Lock expires automatically via TTL if Redis is momentarily unavailable.
    }
  }

  private lockKey(taskId: string): string {
    return `lock:task:${taskId}`;
  }
}
