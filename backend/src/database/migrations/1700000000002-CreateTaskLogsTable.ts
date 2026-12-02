import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateTaskLogsTable1700000000002 implements MigrationInterface {
  name = 'CreateTaskLogsTable1700000000002';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "task_logs" (
        "id" bigserial NOT NULL,
        "task_id" uuid NOT NULL,
        "executed_at" timestamptz NOT NULL,
        "status" varchar(16) NOT NULL,
        "retry_count" int NOT NULL DEFAULT 0,
        "http_status" int,
        "duration_ms" int,
        "message" text NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "pk_task_logs_id" PRIMARY KEY ("id"),
        CONSTRAINT "fk_task_logs_task_id" FOREIGN KEY ("task_id") REFERENCES "tasks"("id") ON DELETE CASCADE,
        CONSTRAINT "chk_task_logs_status" CHECK ("status" IN ('success', 'failed', 'retrying')),
        CONSTRAINT "chk_task_logs_retry_count" CHECK ("retry_count" >= 0)
      )
    `);

    await queryRunner.query(
      `CREATE INDEX "idx_task_logs_task_id_created_at" ON "task_logs" ("task_id", "created_at" DESC)`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_task_logs_status_created_at" ON "task_logs" ("status", "created_at" DESC)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_task_logs_status_created_at"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_task_logs_task_id_created_at"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "task_logs"`);
  }
}
