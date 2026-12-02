import * as dotenv from 'dotenv';
import * as path from 'path';
import { DataSource, DataSourceOptions } from 'typeorm';
import { TaskLog } from '../logs/entities/task-log.entity';
import { Task } from '../tasks/entities/task.entity';
import { CreateTasksTable1700000000001 } from './migrations/1700000000001-CreateTasksTable';
import { CreateTaskLogsTable1700000000002 } from './migrations/1700000000002-CreateTaskLogsTable';

// Load monorepo root .env first, then backend/.env if present (never overrides already-set env vars).
dotenv.config({ path: path.resolve(__dirname, '../../../.env'), quiet: true });
dotenv.config({ path: path.resolve(__dirname, '../../.env'), quiet: true });

export const dataSourceOptions: DataSourceOptions = {
  type: 'postgres',
  host: process.env.POSTGRES_HOST ?? 'localhost',
  port: Number(process.env.POSTGRES_PORT ?? 5432),
  username: process.env.POSTGRES_USER ?? 'postgres',
  password: process.env.POSTGRES_PASSWORD ?? 'postgres',
  database: process.env.POSTGRES_DB ?? 'task_scheduler',
  entities: [Task, TaskLog],
  migrations: [CreateTasksTable1700000000001, CreateTaskLogsTable1700000000002],
  synchronize: false,
  logging: process.env.NODE_ENV === 'development' ? ['error', 'warn', 'migration'] : ['error'],
};

const AppDataSource = new DataSource(dataSourceOptions);

export default AppDataSource;
