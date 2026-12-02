import { customDiscordBackoffStrategy } from '../task-execution.processor';
import {
  calculateRetryDelayMs,
  TaskExecutionRetryableError,
} from './retry-backoff.util';

describe('calculateRetryDelayMs & customDiscordBackoffStrategy', () => {
  it('calculates exponential backoff: baseDelay * 2^retryCount', () => {
    expect(
      calculateRetryDelayMs({ retryCount: 0, baseDelaySeconds: 30, maxDelaySeconds: 3600 }),
    ).toBe(30_000);
    expect(
      calculateRetryDelayMs({ retryCount: 1, baseDelaySeconds: 30, maxDelaySeconds: 3600 }),
    ).toBe(60_000);
    expect(
      calculateRetryDelayMs({ retryCount: 2, baseDelaySeconds: 30, maxDelaySeconds: 3600 }),
    ).toBe(120_000);
    expect(
      calculateRetryDelayMs({ retryCount: 3, baseDelaySeconds: 30, maxDelaySeconds: 3600 }),
    ).toBe(240_000);
  });

  it('caps exponential backoff at maxDelaySeconds', () => {
    expect(
      calculateRetryDelayMs({ retryCount: 10, baseDelaySeconds: 30, maxDelaySeconds: 300 }),
    ).toBe(300_000);
  });

  it('honors Discord 429 retry_after as the minimum delay', () => {
    // Exponential delay is 30s, retry_after is 90s -> 90s wins
    expect(
      calculateRetryDelayMs({
        retryCount: 0,
        baseDelaySeconds: 30,
        maxDelaySeconds: 3600,
        retryAfterSeconds: 90,
      }),
    ).toBe(90_000);

    // Exponential delay is 120s, retry_after is 10s -> 120s wins
    expect(
      calculateRetryDelayMs({
        retryCount: 2,
        baseDelaySeconds: 30,
        maxDelaySeconds: 3600,
        retryAfterSeconds: 10,
      }),
    ).toBe(120_000);
  });

  it('customDiscordBackoffStrategy extracts delayMs from TaskExecutionRetryableError', () => {
    const err = new TaskExecutionRetryableError('Rate limited', 45_000);
    expect(customDiscordBackoffStrategy(1, 'discord-custom', err)).toBe(45_000);
  });

  it('customDiscordBackoffStrategy falls back to exponential backoff for generic errors', () => {
    expect(customDiscordBackoffStrategy(1, 'discord-custom', new Error('boom'))).toBe(30_000);
    expect(customDiscordBackoffStrategy(2, 'discord-custom', new Error('boom'))).toBe(60_000);
  });
});
