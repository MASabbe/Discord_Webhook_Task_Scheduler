import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { TaskLog } from '../../logs/entities/task-log.entity';

export type TaskStatus = 'active' | 'paused';
export type LastRunStatus = 'success' | 'failed' | null;

export interface DiscordEmbedField {
  name: string;
  value: string;
  inline?: boolean;
}

export interface DiscordEmbed {
  title?: string;
  description?: string;
  url?: string;
  color?: number;
  timestamp?: string;
  footer?: { text: string; icon_url?: string };
  author?: { name: string; url?: string; icon_url?: string };
  fields?: DiscordEmbedField[];
}

export interface DiscordWebhookPayload {
  content?: string;
  username?: string;
  avatar_url?: string;
  embeds?: DiscordEmbed[];
  [key: string]: unknown;
}

@Entity({ name: 'tasks' })
@Index('idx_tasks_status', ['status'])
@Index('idx_tasks_last_run_status', ['lastRunStatus'])
export class Task {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 120 })
  name!: string;

  @Column({ type: 'text', nullable: true })
  description!: string | null;

  @Column({ type: 'varchar', length: 100 })
  schedule!: string;

  @Column({ type: 'varchar', length: 64, default: 'UTC' })
  timezone!: string;

  @Column({ name: 'webhook_url', type: 'text' })
  webhookUrl!: string;

  @Column({ type: 'jsonb' })
  payload!: DiscordWebhookPayload;

  @Column({ name: 'max_retry', type: 'int', default: 3 })
  maxRetry!: number;

  @Column({ name: 'retry_delay_seconds', type: 'int', default: 30 })
  retryDelaySeconds!: number;

  @Column({ type: 'varchar', length: 16, default: 'active' })
  status!: TaskStatus;

  @Column({ name: 'last_run_status', type: 'varchar', length: 16, nullable: true })
  lastRunStatus!: LastRunStatus;

  @Column({ name: 'last_run_at', type: 'timestamptz', nullable: true })
  lastRunAt!: Date | null;

  @Column({ name: 'next_run_at', type: 'timestamptz', nullable: true })
  nextRunAt!: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;

  @OneToMany(() => TaskLog, (log) => log.task)
  logs?: TaskLog[];
}
