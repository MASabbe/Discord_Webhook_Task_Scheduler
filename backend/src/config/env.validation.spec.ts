import { maskWebhookUrl } from '../common/utils/mask-webhook.util';
import { validateEnv } from './env.validation';

describe('validateEnv', () => {
  const validConfig = {
    NODE_ENV: 'test',
    BACKEND_PORT: '3001',
    LOG_LEVEL: 'silent',
    API_KEY: 'super-secret-api-key',
    POSTGRES_USER: 'postgres',
    POSTGRES_PASSWORD: 'postgres',
    POSTGRES_DB: 'task_scheduler',
    POSTGRES_HOST: 'localhost',
    POSTGRES_PORT: '5432',
    REDIS_HOST: 'localhost',
    REDIS_PORT: '6379',
    DISCORD_REQUEST_TIMEOUT_MS: '10000',
    RETRY_MAX_DELAY_SECONDS: '3600',
  };

  it('parses valid environment configuration with numeric coercion', () => {
    const result = validateEnv(validConfig);
    expect(result.BACKEND_PORT).toBe(3001);
    expect(result.POSTGRES_PORT).toBe(5432);
    expect(result.REDIS_PORT).toBe(6379);
    expect(result.API_KEY).toBe('super-secret-api-key');
  });

  it('throws a clear error when required variables are missing', () => {
    expect(() => validateEnv({})).toThrow('Invalid environment configuration');
  });
});

describe('maskWebhookUrl', () => {
  it('masks the Discord webhook token segment', () => {
    const masked = maskWebhookUrl(
      'https://discord.com/api/webhooks/123456789012345678/abcDEF_123-xyz',
    );
    expect(masked).toBe('https://discord.com/api/webhooks/123456789012345678/••••');
  });

  it('returns fallback mask for unrecognized URLs', () => {
    expect(maskWebhookUrl('https://example.com/secret')).toBe('••••');
  });
});
