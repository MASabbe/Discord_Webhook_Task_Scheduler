import {
  registerDecorator,
  ValidationOptions,
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from 'class-validator';

export const DISCORD_WEBHOOK_URL_REGEX =
  /^https:\/\/(?:(?:ptb|canary)\.)?discord(?:app)?\.com\/api(?:\/v\d+)?\/webhooks\/\d+\/[\w-]+$/;

export function isValidDiscordWebhookUrl(url: unknown): boolean {
  return typeof url === 'string' && DISCORD_WEBHOOK_URL_REGEX.test(url);
}

@ValidatorConstraint({ name: 'isDiscordWebhookUrl', async: false })
export class DiscordWebhookUrlConstraint implements ValidatorConstraintInterface {
  validate(value: unknown): boolean {
    return isValidDiscordWebhookUrl(value);
  }

  defaultMessage(): string {
    return 'webhookUrl must be a valid HTTPS Discord webhook URL (https://discord.com/api/webhooks/<id>/<token>)';
  }
}

export function IsDiscordWebhookUrl(validationOptions?: ValidationOptions): PropertyDecorator {
  return (object: object, propertyName: string | symbol) => {
    registerDecorator({
      target: object.constructor,
      propertyName: String(propertyName),
      options: validationOptions,
      constraints: [],
      validator: DiscordWebhookUrlConstraint,
    });
  };
}
