import type { DiscordWebhookPayload } from '@/types';

export const DISCORD_WEBHOOK_URL_REGEX =
  /^https:\/\/(?:(?:ptb|canary)\.)?discord(?:app)?\.com\/api(?:\/v\d+)?\/webhooks\/\d+\/[\w-]+$/;

export const CRON_PRESETS = [
  { label: 'Every minute', value: '* * * * *' },
  { label: 'Every 5 minutes', value: '*/5 * * * *' },
  { label: 'Every 15 minutes', value: '*/15 * * * *' },
  { label: 'Every hour', value: '0 * * * *' },
  { label: 'Daily at 09:00', value: '0 9 * * *' },
  { label: 'Weekdays at 09:00', value: '0 9 * * 1-5' },
  { label: 'Weekly (Mon 09:00)', value: '0 9 * * 1' },
] as const;

export const COMMON_TIMEZONES = [
  'UTC',
  'Asia/Jakarta',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Europe/London',
  'Europe/Berlin',
  'America/New_York',
  'America/Los_Angeles',
  'Australia/Sydney',
] as const;

export const DEFAULT_DISCORD_PAYLOAD: DiscordWebhookPayload = {
  content: 'Scheduled task executed successfully!',
  username: 'Task Scheduler Bot',
  embeds: [
    {
      title: 'Daily Status Check',
      description: 'All systems are operational.',
      color: 3066993,
      fields: [
        { name: 'Environment', value: 'Production', inline: true },
        { name: 'Status', value: 'Healthy', inline: true },
      ],
      footer: { text: 'Discord Task Scheduler' },
    },
  ],
};

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function validateDiscordPayloadClient(payload: unknown): string[] {
  const errors: string[] = [];

  if (!isPlainObject(payload)) {
    return ['Payload must be a JSON object'];
  }

  const serialized = JSON.stringify(payload);
  if (new TextEncoder().encode(serialized).length > 100 * 1024) {
    errors.push('Payload must not exceed 100 KB');
  }

  const { content, username, embeds } = payload;

  let hasContent = false;
  if (content !== undefined && content !== null) {
    if (typeof content !== 'string') {
      errors.push('content must be a string');
    } else {
      if (content.length > 2000) errors.push('content must not exceed 2000 characters');
      if (content.trim().length > 0) hasContent = true;
    }
  }

  if (username !== undefined && username !== null) {
    if (typeof username !== 'string') {
      errors.push('username must be a string');
    } else if (username.length > 80) {
      errors.push('username must not exceed 80 characters');
    }
  }

  let hasEmbeds = false;
  if (embeds !== undefined && embeds !== null) {
    if (!Array.isArray(embeds)) {
      errors.push('embeds must be an array');
    } else {
      if (embeds.length > 10) errors.push('embeds must contain at most 10 items');
      if (embeds.length > 0) hasEmbeds = true;

      let totalChars = 0;
      embeds.forEach((embed, i) => {
        if (!isPlainObject(embed)) {
          errors.push(`embeds[${i}] must be an object`);
          return;
        }
        if (embed.title !== undefined && embed.title !== null) {
          if (typeof embed.title !== 'string') errors.push(`embeds[${i}].title must be a string`);
          else {
            if (embed.title.length > 256) errors.push(`embeds[${i}].title max 256 chars`);
            totalChars += embed.title.length;
          }
        }
        if (embed.description !== undefined && embed.description !== null) {
          if (typeof embed.description !== 'string') {
            errors.push(`embeds[${i}].description must be a string`);
          } else {
            if (embed.description.length > 4096) errors.push(`embeds[${i}].description max 4096 chars`);
            totalChars += embed.description.length;
          }
        }
        if (embed.color !== undefined && embed.color !== null) {
          if (
            typeof embed.color !== 'number' ||
            !Number.isInteger(embed.color) ||
            embed.color < 0 ||
            embed.color > 16777215
          ) {
            errors.push(`embeds[${i}].color must be integer 0–16777215`);
          }
        }
        if (embed.footer !== undefined && embed.footer !== null) {
          if (!isPlainObject(embed.footer)) errors.push(`embeds[${i}].footer must be an object`);
          else if (embed.footer.text !== undefined) {
            if (typeof embed.footer.text !== 'string') errors.push(`embeds[${i}].footer.text must be string`);
            else {
              if (embed.footer.text.length > 2048) errors.push(`embeds[${i}].footer.text max 2048 chars`);
              totalChars += embed.footer.text.length;
            }
          }
        }
        if (embed.author !== undefined && embed.author !== null) {
          if (!isPlainObject(embed.author)) errors.push(`embeds[${i}].author must be an object`);
          else if (embed.author.name !== undefined) {
            if (typeof embed.author.name !== 'string') errors.push(`embeds[${i}].author.name must be string`);
            else {
              if (embed.author.name.length > 256) errors.push(`embeds[${i}].author.name max 256 chars`);
              totalChars += embed.author.name.length;
            }
          }
        }
        if (embed.fields !== undefined && embed.fields !== null) {
          if (!Array.isArray(embed.fields)) errors.push(`embeds[${i}].fields must be an array`);
          else {
            if (embed.fields.length > 25) errors.push(`embeds[${i}].fields max 25 items`);
            embed.fields.forEach((field, fi) => {
              if (!isPlainObject(field)) {
                errors.push(`embeds[${i}].fields[${fi}] must be an object`);
                return;
              }
              if (typeof field.name !== 'string' || !field.name.trim()) {
                errors.push(`embeds[${i}].fields[${fi}].name is required`);
              } else {
                if (field.name.length > 256) errors.push(`embeds[${i}].fields[${fi}].name max 256 chars`);
                totalChars += field.name.length;
              }
              if (typeof field.value !== 'string' || !field.value.trim()) {
                errors.push(`embeds[${i}].fields[${fi}].value is required`);
              } else {
                if (field.value.length > 1024) errors.push(`embeds[${i}].fields[${fi}].value max 1024 chars`);
                totalChars += field.value.length;
              }
            });
          }
        }
      });

      if (totalChars > 6000) {
        errors.push('Combined text across all embeds must not exceed 6000 characters');
      }
    }
  }

  if (!hasContent && !hasEmbeds) {
    errors.push('Payload must include non-empty "content" or at least one embed');
  }

  return errors;
}

export function isValidIanaTimezone(tz: string): boolean {
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}
