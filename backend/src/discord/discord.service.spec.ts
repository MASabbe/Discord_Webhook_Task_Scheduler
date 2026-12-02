import { ConfigService } from '@nestjs/config';
import { AxiosError, AxiosHeaders, AxiosInstance } from 'axios';
import { EnvironmentVariables } from '../config/env.validation';
import { DiscordWebhookPayload } from '../tasks/entities/task.entity';
import { DiscordService } from './discord.service';

describe('DiscordService (mocked HTTP)', () => {
  const webhookUrl = 'https://discord.com/api/webhooks/123456789012345678/superSecretToken_999';
  const payload: DiscordWebhookPayload = {
    content: 'Task executed successfully!',
    username: 'Task Bot',
    embeds: [{ title: 'Done', description: 'Payload sent verbatim', color: 3066993 }],
  };

  let mockPost: jest.Mock;
  let service: DiscordService;

  beforeEach(() => {
    mockPost = jest.fn();
    const httpClient = { post: mockPost } as unknown as AxiosInstance;
    const configService = {
      get: jest.fn((key: keyof EnvironmentVariables) =>
        key === 'DISCORD_REQUEST_TIMEOUT_MS' ? 10000 : undefined,
      ),
    } as unknown as ConfigService<EnvironmentVariables, true>;

    service = new DiscordService(httpClient, configService);
  });

  it('sends the stored payload verbatim and treats 204 as success', async () => {
    mockPost.mockResolvedValue({
      status: 204,
      statusText: 'No Content',
      data: '',
      headers: {},
    });

    const result = await service.sendWebhook(webhookUrl, payload);

    expect(mockPost).toHaveBeenCalledTimes(1);
    const [calledUrl, calledBody, calledConfig] = mockPost.mock.calls[0];
    expect(calledUrl).toBe(webhookUrl);
    expect(calledBody).toBe(payload);
    expect(JSON.stringify(calledBody)).toBe(JSON.stringify(payload));
    expect(calledConfig.headers['Content-Type']).toBe('application/json');
    expect(calledConfig.timeout).toBe(10000);

    expect(result.ok).toBe(true);
    expect(result.httpStatus).toBe(204);
    expect(result.retryAfterSeconds).toBeNull();
    expect(result.durationMs).toBeGreaterThanOrEqual(0);
  });

  it('handles 4xx client error responses without leaking webhook token', async () => {
    mockPost.mockResolvedValue({
      status: 400,
      statusText: 'Bad Request',
      data: { message: 'Cannot send an empty message' },
      headers: {},
    });

    const result = await service.sendWebhook(webhookUrl, payload);

    expect(result.ok).toBe(false);
    expect(result.httpStatus).toBe(400);
    expect(result.message).toContain('HTTP 400');
    expect(result.message).toContain('Cannot send an empty message');
    expect(result.message).not.toContain('superSecretToken_999');
  });

  it('handles 5xx server error responses', async () => {
    mockPost.mockResolvedValue({
      status: 502,
      statusText: 'Bad Gateway',
      data: 'Bad Gateway',
      headers: {},
    });

    const result = await service.sendWebhook(webhookUrl, payload);

    expect(result.ok).toBe(false);
    expect(result.httpStatus).toBe(502);
    expect(result.message).toContain('HTTP 502');
  });

  it('extracts retry_after from Discord 429 JSON response body', async () => {
    mockPost.mockResolvedValue({
      status: 429,
      statusText: 'Too Many Requests',
      data: { message: 'You are being rate limited.', retry_after: 45.5 },
      headers: {},
    });

    const result = await service.sendWebhook(webhookUrl, payload);

    expect(result.ok).toBe(false);
    expect(result.httpStatus).toBe(429);
    expect(result.retryAfterSeconds).toBe(45.5);
    expect(result.message).toContain('retry_after=45.5s');
  });

  it('falls back to Retry-After header on 429 when body omits retry_after', async () => {
    mockPost.mockResolvedValue({
      status: 429,
      statusText: 'Too Many Requests',
      data: { message: 'Rate limited' },
      headers: { 'retry-after': '12' },
    });

    const result = await service.sendWebhook(webhookUrl, payload);

    expect(result.ok).toBe(false);
    expect(result.httpStatus).toBe(429);
    expect(result.retryAfterSeconds).toBe(12);
  });

  it('handles Axios timeout errors', async () => {
    const timeoutErr = new AxiosError(
      'timeout of 10000ms exceeded',
      'ECONNABORTED',
      { headers: new AxiosHeaders() },
    );
    mockPost.mockRejectedValue(timeoutErr);

    const result = await service.sendWebhook(webhookUrl, payload);

    expect(result.ok).toBe(false);
    expect(result.httpStatus).toBeNull();
    expect(result.message).toContain('timed out');
  });

  it('handles Axios network errors', async () => {
    const netErr = new AxiosError('connect ECONNREFUSED', 'ECONNREFUSED', {
      headers: new AxiosHeaders(),
    });
    mockPost.mockRejectedValue(netErr);

    const result = await service.sendWebhook(webhookUrl, payload);

    expect(result.ok).toBe(false);
    expect(result.httpStatus).toBeNull();
    expect(result.message).toContain('ECONNREFUSED');
  });
});
