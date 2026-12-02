import cronstrue from 'cronstrue';
import { format, formatDistanceToNow, isValid, parseISO } from 'date-fns';

export function formatDateTime(value: string | Date | null | undefined): string {
  if (!value) return '—';
  const date = typeof value === 'string' ? parseISO(value) : value;
  if (!isValid(date)) return '—';
  return format(date, 'MMM d, yyyy · HH:mm:ss');
}

export function formatRelativeTime(value: string | Date | null | undefined): string {
  if (!value) return 'Never';
  const date = typeof value === 'string' ? parseISO(value) : value;
  if (!isValid(date)) return 'Never';
  return formatDistanceToNow(date, { addSuffix: true });
}

export function formatBucketLabel(bucketIso: string, range: '24h' | '7d'): string {
  const date = parseISO(bucketIso);
  if (!isValid(date)) return bucketIso;
  return range === '7d' ? format(date, 'MMM d') : format(date, 'HH:mm');
}

export function describeCron(expression: string): { valid: boolean; text: string } {
  const trimmed = expression.trim();
  const fields = trimmed.split(/\s+/);
  if (fields.length !== 5) {
    return { valid: false, text: 'Must be a 5-field cron expression (min hour dom mon dow)' };
  }

  try {
    const text = cronstrue.toString(trimmed, {
      use24HourTimeFormat: true,
      throwExceptionOnParseError: true,
    });
    return { valid: true, text };
  } catch {
    return { valid: false, text: 'Invalid cron expression' };
  }
}

export function discordColorToHex(color?: number): string {
  if (typeof color !== 'number' || !Number.isInteger(color) || color < 0 || color > 16777215) {
    return '#5865F2';
  }
  return `#${color.toString(16).padStart(6, '0')}`;
}

export function formatPercent(rate: number): string {
  if (!Number.isFinite(rate)) return '0%';
  return `${(rate * 100).toFixed(1)}%`;
}
