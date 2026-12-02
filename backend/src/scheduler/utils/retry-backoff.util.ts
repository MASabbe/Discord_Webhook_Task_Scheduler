export interface RetryDelayInput {
  retryCount: number;
  baseDelaySeconds: number;
  maxDelaySeconds: number;
  retryAfterSeconds?: number | null;
}

/**
 * Calculates exponential backoff delay in milliseconds:
 *   expDelay = min(baseDelaySeconds * 2^retryCount, maxDelaySeconds)
 * When Discord returns HTTP 429 with `retry_after`, `retry_after` is honored
 * as the minimum delay for the next attempt.
 */
export function calculateRetryDelayMs(input: RetryDelayInput): number {
  const { retryCount, baseDelaySeconds, maxDelaySeconds, retryAfterSeconds } = input;
  const safeRetryCount = Math.max(0, retryCount);
  const exponentialSeconds = Math.min(
    baseDelaySeconds * Math.pow(2, safeRetryCount),
    maxDelaySeconds,
  );

  const effectiveSeconds =
    retryAfterSeconds !== undefined && retryAfterSeconds !== null && retryAfterSeconds > 0
      ? Math.max(exponentialSeconds, retryAfterSeconds)
      : exponentialSeconds;

  return Math.max(0, Math.round(effectiveSeconds * 1000));
}

export class TaskExecutionRetryableError extends Error {
  readonly delayMs: number;

  constructor(message: string, delayMs: number) {
    super(message);
    this.name = 'TaskExecutionRetryableError';
    this.delayMs = delayMs;
  }
}
