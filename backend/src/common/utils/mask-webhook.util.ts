const DISCORD_WEBHOOK_MASK_REGEX =
  /^(https:\/\/(?:(?:ptb|canary)\.)?discord(?:app)?\.com\/api(?:\/v\d+)?\/webhooks\/\d+\/)([\w-]+)$/;

/**
 * Masks the secret token segment of a Discord webhook URL so it is never leaked
 * in API responses or logs (e.g. `.../webhooks/123456/••••`).
 */
export function maskWebhookUrl(url: string): string {
  const match = DISCORD_WEBHOOK_MASK_REGEX.exec(url);
  if (match) {
    return `${match[1]}••••`;
  }
  return '••••';
}
