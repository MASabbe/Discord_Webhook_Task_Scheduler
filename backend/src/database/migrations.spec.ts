import { QueryRunner } from 'typeorm';
import { dataSourceOptions } from './data-source';
import { CreateTasksTable1700000000001 } from './migrations/1700000000001-CreateTasksTable';
import { CreateTaskLogsTable1700000000002 } from './migrations/1700000000002-CreateTaskLogsTable';

describe('Database DataSource & Migrations', () => {
  it('enforces synchronize: false and registers both entities and migrations', () => {
    expect(dataSourceOptions.synchronize).toBe(false);
    expect(dataSourceOptions.entities).toHaveLength(2);
    expect(dataSourceOptions.migrations).toHaveLength(2);
  });

  it('CreateTasksTable migration defines required columns, jsonb payload, and indexes, and reverts cleanly', async () => {
    const queries: string[] = [];
    const mockRunner = {
      query: jest.fn(async (sql: string) => {
        queries.push(sql);
      }),
    } as unknown as QueryRunner;

    const migration = new CreateTasksTable1700000000001();
    await migration.up(mockRunner);

    const upSql = queries.join('\n');
    expect(upSql).toContain('CREATE TABLE "tasks"');
    expect(upSql).toContain('gen_random_uuid()');
    expect(upSql).toContain('"payload" jsonb NOT NULL');
    expect(upSql).toContain('idx_tasks_status');
    expect(upSql).toContain('idx_tasks_last_run_status');

    queries.length = 0;
    await migration.down(mockRunner);
    const downSql = queries.join('\n');
    expect(downSql).toContain('DROP TABLE IF EXISTS "tasks"');
  });

  it('CreateTaskLogsTable migration defines FK ON DELETE CASCADE and composite DESC indexes, and reverts cleanly', async () => {
    const queries: string[] = [];
    const mockRunner = {
      query: jest.fn(async (sql: string) => {
        queries.push(sql);
      }),
    } as unknown as QueryRunner;

    const migration = new CreateTaskLogsTable1700000000002();
    await migration.up(mockRunner);

    const upSql = queries.join('\n');
    expect(upSql).toContain('CREATE TABLE "task_logs"');
    expect(upSql).toContain('"id" bigserial NOT NULL');
    expect(upSql).toContain('REFERENCES "tasks"("id") ON DELETE CASCADE');
    expect(upSql).toContain('idx_task_logs_task_id_created_at');
    expect(upSql).toContain('"created_at" DESC');
    expect(upSql).toContain('idx_task_logs_status_created_at');

    queries.length = 0;
    await migration.down(mockRunner);
    const downSql = queries.join('\n');
    expect(downSql).toContain('DROP TABLE IF EXISTS "task_logs"');
  });
});
