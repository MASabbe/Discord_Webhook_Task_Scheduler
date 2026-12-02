import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EnvironmentVariables } from '../config/env.validation';
import { TaskLog } from '../logs/entities/task-log.entity';
import { Task } from '../tasks/entities/task.entity';
import { CreateTasksTable1700000000001 } from './migrations/1700000000001-CreateTasksTable';
import { CreateTaskLogsTable1700000000002 } from './migrations/1700000000002-CreateTaskLogsTable';

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService<EnvironmentVariables, true>) => {
        const nodeEnv = configService.get('NODE_ENV', { infer: true });

        return {
          type: 'postgres',
          host: configService.get('POSTGRES_HOST', { infer: true }),
          port: configService.get('POSTGRES_PORT', { infer: true }),
          username: configService.get('POSTGRES_USER', { infer: true }),
          password: configService.get('POSTGRES_PASSWORD', { infer: true }),
          database: configService.get('POSTGRES_DB', { infer: true }),
          entities: [Task, TaskLog],
          migrations: [CreateTasksTable1700000000001, CreateTaskLogsTable1700000000002],
          synchronize: false,
          migrationsRun: nodeEnv !== 'test',
          logging: nodeEnv === 'development' ? ['error', 'warn', 'migration'] : ['error'],
        };
      },
    }),
  ],
})
export class DatabaseModule {}
