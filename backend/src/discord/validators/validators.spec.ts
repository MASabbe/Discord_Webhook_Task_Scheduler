import {
  computeNextRunAt,
  isValidFiveFieldCron,
  isValidIanaTimezone,
} from '../../tasks/utils/cron.util';
import { validateDiscordPayload } from './discord-payload.validator';
import { isValidDiscordWebhookUrl } from './discord-webhook-url.validator';

describe('Discord Webhook URL Validator (SSRF protection)', () => {
  it.each([
    'https://discord.com/api/webhooks/123456789012345678/abcDEF_123-xyz',
    'https://discordapp.com/api/webhooks/123456789012345678/abcDEF_123-xyz',
    'https://ptb.discord.com/api/webhooks/123456789012345678/token_123',
    'https://canary.discord.com/api/v10/webhooks/123456789012345678/token-123',
  ])('accepts valid Discord webhook URL: %s', (url) => {
    expect(isValidDiscordWebhookUrl(url)).toBe(true);
  });

  it.each([
    'http://discord.com/api/webhooks/123456/token',
    'https://localhost/api/webhooks/123456/token',
    'https://127.0.0.1/api/webhooks/123456/token',
    'https://169.254.169.254/latest/meta-data/',
    'https://evil-discord.com/api/webhooks/123456/token',
    'https://discord.com.evil.com/api/webhooks/123456/token',
    'https://discord.com/api/webhooks/not-a-number/token',
    'https://discord.com/api/webhooks/123456/token?wait=true',
    '',
    null,
    12345,
  ])('rejects invalid or unsafe URL: %p', (url) => {
    expect(isValidDiscordWebhookUrl(url)).toBe(false);
  });
});

describe('Discord Payload Validator', () => {
  it('accepts a valid payload with content and embeds', () => {
    const errors = validateDiscordPayload({
      content: 'Task executed successfully!',
      username: 'Task Bot',
      embeds: [
        {
          title: 'Task Completed',
          description: 'Task #123 has been completed',
          color: 3066993,
          author: { name: 'Scheduler' },
          footer: { text: 'Automated' },
          fields: [{ name: 'Duration', value: '120ms', inline: true }],
        },
      ],
    });
    expect(errors).toEqual([]);
  });

  it('accepts embeds-only payload without content', () => {
    expect(validateDiscordPayload({ embeds: [{ title: 'Alert' }] })).toEqual([]);
  });

  it('rejects non-object payloads (array, string, null)', () => {
    expect(validateDiscordPayload(['bad'])).toContain('payload must be a JSON object');
    expect(validateDiscordPayload('hello')).toContain('payload must be a JSON object');
    expect(validateDiscordPayload(null)).toContain('payload must be a JSON object');
  });

  it('rejects payloads missing both content and embeds', () => {
    const errors = validateDiscordPayload({ username: 'Bot' });
    expect(errors[0]).toMatch(/at least one/);
  });

  it('enforces content, username, embed count, field count, color, and combined 6000-char limits', () => {
    expect(validateDiscordPayload({ content: 'a'.repeat(2001) })).toHaveLength(1);
    expect(validateDiscordPayload({ content: 'ok', username: 'u'.repeat(81) })).toHaveLength(1);
    expect(
      validateDiscordPayload({
        embeds: Array.from({ length: 11 }, () => ({ title: 'x' })),
      }),
    ).toContain('payload.embeds must contain at most 10 items');

    expect(
      validateDiscordPayload({
        embeds: [{ title: 'x', color: 16777216 }],
      }),
    ).toContain('payload.embeds[0].color must be an integer between 0 and 16777215');

    expect(
      validateDiscordPayload({
        embeds: [
          {
            title: 'x',
            fields: Array.from({ length: 26 }, (_, i) => ({ name: `f${i}`, value: 'v' })),
          },
        ],
      }),
    ).toContain('payload.embeds[0].fields must contain at most 25 items');

    expect(
      validateDiscordPayload({
        embeds: [
          { description: 'a'.repeat(3500) },
          { description: 'b'.repeat(2600) },
        ],
      }),
    ).toContain('combined text across all embeds must not exceed 6000 characters');
  });

  it('rejects payloads exceeding 100 KB', () => {
    const errors = validateDiscordPayload({
      content: 'ok',
      extra: 'x'.repeat(105 * 1024),
    });
    expect(errors.some((e) => e.includes('100 KB'))).toBe(true);
  });
});

describe('Cron & Timezone Validators', () => {
  it('accepts valid 5-field cron expressions and rejects invalid or 6-field ones', () => {
    expect(isValidFiveFieldCron('* * * * *')).toBe(true);
    expect(isValidFiveFieldCron('0 9 * * 1-5')).toBe(true);
    expect(isValidFiveFieldCron('*/15 8-18 * * *')).toBe(true);
    expect(isValidFiveFieldCron('0 * * * * *')).toBe(false);
    expect(isValidFiveFieldCron('not a cron')).toBe(false);
    expect(isValidFiveFieldCron('99 * * * *')).toBe(false);
  });

  it('validates IANA timezones and computes future nextRunAt', () => {
    expect(isValidIanaTimezone('UTC')).toBe(true);
    expect(isValidIanaTimezone('Asia/Jakarta')).toBe(true);
    expect(isValidIanaTimezone('Invalid/Timezone')).toBe(false);
    expect(isValidIanaTimezone('')).toBe(false);

    const next = computeNextRunAt('* * * * *', 'Asia/Jakarta');
    expect(next).toBeInstanceOf(Date);
    expect(next.getTime()).toBeGreaterThan(Date.now() - 1000);
  });
});
