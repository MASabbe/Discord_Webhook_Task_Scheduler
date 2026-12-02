import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateTasksTable1700000000001 implements MigrationInterface {
  name = 'CreateTasksTable1700000000001';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "tasks" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "name" varchar(120) NOT NULL,
        "description" text,
        "schedule" varchar(100) NOT NULL,
        "timezone" varchar(64) NOT NULL DEFAULT 'UTC',
        "webhook_url" text NOT NULL,
        "payload" jsonb NOT NULL,
        "max_retry" int NOT NULL DEFAULT 3,
        "retry_delay_seconds" int NOT NULL DEFAULT 30,
        "status" varchar(16) NOT NULL DEFAULT 'active',
        "last_run_status" varchar(16),
        "last_run_at" timestamptz,
        "next_run_at" timestamptz,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "pk_tasks_id" PRIMARY KEY ("id"),
        CONSTRAINT "chk_tasks_status" CHECK ("status" IN ('active', 'paused')),
        CONSTRAINT "chk_tasks_last_run_status" CHECK ("last_run_status" IS NULL OR "last_run_status" IN ('success', 'failed')),
        CONSTRAINT "chk_tasks_max_retry" CHECK ("max_retry" >= 0 AND "max_retry" <= 10),
        CONSTRAINT "chk_tasks_retry_delay_seconds" CHECK ("retry_delay_seconds" >= 1)
      )
    `);

    await queryRunner.query(`CREATE INDEX "idx_tasks_status" ON "tasks" ("status")`);
    await queryRunner.query(
      `CREATE INDEX "idx_tasks_last_run_status" ON "tasks" ("last_run_status")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_tasks_last_run_status"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_tasks_status"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "tasks"`);
  }
}
