export type TaskStatus = 'active' | 'paused';
export type LastRunStatus = 'success' | 'failed' | null;
export type TaskLogStatus = 'success' | 'failed' | 'retrying';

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

export interface Task {
  id: string;
  name: string;
  description: string | null;
  schedule: string;
  timezone: string;
  webhookUrl: string;
  payload: DiscordWebhookPayload;
  maxRetry: number;
  retryDelaySeconds: number;
  status: TaskStatus;
  lastRunStatus: LastRunStatus;
  lastRunAt: string | null;
  nextRunAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TaskLog {
  id: string;
  taskId: string;
  taskName?: string;
  executedAt: string;
  status: TaskLogStatus;
  retryCount: number;
  httpStatus: number | null;
  durationMs: number | null;
  message: string;
  createdAt: string;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: PaginationMeta;
}

export interface ApiErrorResponse {
  statusCode: number;
  error: string;
  message: string;
  details?: string[];
}

export interface ExecutionSeriesBucket {
  bucket: string;
  success: number;
  failed: number;
  retrying: number;
}

export interface RecentFailure {
  taskId: string;
  taskName: string;
  message: string;
  executedAt: string;
}

export interface DashboardSummary {
  totalTasks: number;
  activeTasks: number;
  pausedTasks: number;
  failedTasks: number;
  executionsLast24h: {
    success: number;
    failed: number;
    retrying: number;
  };
  executionsSeries: ExecutionSeriesBucket[];
  successRate: number;
  recentFailures: RecentFailure[];
}
