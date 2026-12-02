import {
  registerDecorator,
  ValidationOptions,
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from 'class-validator';
import { CronExpressionParser } from 'cron-parser';

export function isValidIanaTimezone(timezone: unknown): boolean {
  if (typeof timezone !== 'string' || timezone.trim().length === 0) {
    return false;
  }

  try {
    Intl.DateTimeFormat(undefined, { timeZone: timezone });
    return true;
  } catch {
    return false;
  }
}

export function isValidFiveFieldCron(schedule: unknown): boolean {
  if (typeof schedule !== 'string') {
    return false;
  }

  const trimmed = schedule.trim();
  const fields = trimmed.split(/\s+/);
  if (fields.length !== 5) {
    return false;
  }

  try {
    CronExpressionParser.parse(trimmed, { tz: 'UTC' });
    return true;
  } catch {
    return false;
  }
}

export function computeNextRunAt(schedule: string, timezone = 'UTC'): Date {
  const interval = CronExpressionParser.parse(schedule.trim(), { tz: timezone });
  return interval.next().toDate();
}

@ValidatorConstraint({ name: 'isFiveFieldCron', async: false })
export class FiveFieldCronConstraint implements ValidatorConstraintInterface {
  validate(value: unknown): boolean {
    return isValidFiveFieldCron(value);
  }

  defaultMessage(): string {
    return 'schedule must be a valid 5-field cron expression (e.g. "*/5 * * * *")';
  }
}

export function IsFiveFieldCron(validationOptions?: ValidationOptions): PropertyDecorator {
  return (object: object, propertyName: string | symbol) => {
    registerDecorator({
      target: object.constructor,
      propertyName: String(propertyName),
      options: validationOptions,
      constraints: [],
      validator: FiveFieldCronConstraint,
    });
  };
}

@ValidatorConstraint({ name: 'isIanaTimezone', async: false })
export class IanaTimezoneConstraint implements ValidatorConstraintInterface {
  validate(value: unknown): boolean {
    return isValidIanaTimezone(value);
  }

  defaultMessage(): string {
    return 'timezone must be a valid IANA timezone (e.g. "UTC", "Asia/Jakarta")';
  }
}

export function IsIanaTimezone(validationOptions?: ValidationOptions): PropertyDecorator {
  return (object: object, propertyName: string | symbol) => {
    registerDecorator({
      target: object.constructor,
      propertyName: String(propertyName),
      options: validationOptions,
      constraints: [],
      validator: IanaTimezoneConstraint,
    });
  };
}
