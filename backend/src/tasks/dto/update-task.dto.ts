import { Transform } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { IsDiscordPayload } from '../../discord/validators/discord-payload.validator';
import { IsDiscordWebhookUrl } from '../../discord/validators/discord-webhook-url.validator';
import { DiscordWebhookPayload, TaskStatus } from '../entities/task.entity';
import { IsFiveFieldCron, IsIanaTimezone } from '../utils/cron.util';

export class UpdateTaskDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @ValidateIf((_, value: unknown) => value !== null && value !== undefined)
  @IsString()
  @MaxLength(2000)
  description?: string | null;

  @IsOptional()
  @IsString()
  @IsFiveFieldCron()
  schedule?: string;

  @IsOptional()
  @IsString()
  @IsIanaTimezone()
  timezone?: string;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' && value.trim() === '' ? undefined : value,
  )
  @IsString()
  @IsDiscordWebhookUrl()
  webhookUrl?: string;

  @IsOptional()
  @IsDiscordPayload()
  payload?: DiscordWebhookPayload;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10)
  maxRetry?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(3600)
  retryDelaySeconds?: number;

  @IsOptional()
  @IsIn(['active', 'paused'])
  status?: TaskStatus;
}
