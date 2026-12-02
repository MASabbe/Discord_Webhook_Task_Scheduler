import { Injectable, OnModuleDestroy, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { DataSource } from 'typeorm';
import { EnvironmentVariables } from '../config/env.validation';

export interface HealthCheckResponse {
  status: 'ok' | 'degraded';
  checks: {
    database: 'up' | 'down';
    redis: 'up' | 'down';
  };
  timestamp: string;
}

@Injectable()
export class HealthService implements OnModuleDestroy {
  private readonly redis: Redis;

  constructor(
    private readonly dataSource: DataSource,
    configService: ConfigService<EnvironmentVariables, true>,
  ) {
    this.redis = new Redis({
      host: configService.get('REDIS_HOST', { infer: true }),
      port: configService.get('REDIS_PORT', { infer: true }),
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      connectTimeout: 2000,
      enableOfflineQueue: false,
      retryStrategy: () => null,
    });
    // Prevent unhandled Redis error events from crashing the process during readiness probes.
    this.redis.on('error', () => undefined);
  }

  async onModuleDestroy(): Promise<void> {
    try {
      await this.redis.quit();
    } catch {
      this.redis.disconnect();
    }
  }

  async check(): Promise<HealthCheckResponse> {
    const [dbUp, redisUp] = await Promise.all([this.checkDatabase(), this.checkRedis()]);

    const payload: HealthCheckResponse = {
      status: dbUp && redisUp ? 'ok' : 'degraded',
      checks: {
        database: dbUp ? 'up' : 'down',
        redis: redisUp ? 'up' : 'down',
      },
      timestamp: new Date().toISOString(),
    };

    if (!dbUp || !redisUp) {
      const details: string[] = [];
      if (!dbUp) {
        details.push('database: down');
      }
      if (!redisUp) {
        details.push('redis: down');
      }
      throw new ServiceUnavailableException({
        error: 'Service Unavailable',
        message: 'One or more dependencies are unavailable',
        details,
      });
    }

    return payload;
  }

  private async checkDatabase(): Promise<boolean> {
    try {
      await this.dataSource.query('SELECT 1');
      return true;
    } catch {
      return false;
    }
  }

  private async checkRedis(): Promise<boolean> {
    try {
      if (this.redis.status === 'wait' || this.redis.status === 'end') {
        await this.redis.connect();
      }
      const pong = await this.redis.ping();
      return pong === 'PONG';
    } catch {
      return false;
    }
  }
}
