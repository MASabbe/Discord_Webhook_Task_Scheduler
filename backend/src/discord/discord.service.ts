import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios, { AxiosError, AxiosInstance } from 'axios';
import { maskWebhookUrl } from '../common/utils/mask-webhook.util';
import { EnvironmentVariables } from '../config/env.validation';
import { DiscordWebhookPayload } from '../tasks/entities/task.entity';

export const DISCORD_HTTP_CLIENT = Symbol('DISCORD_HTTP_CLIENT');

export interface DiscordDeliveryResult {
  ok: boolean;
  httpStatus: number | null;
  durationMs: number;
  message: string;
  retryAfterSeconds: number | null;
}

@Injectable()
export class DiscordService {
  private readonly logger = new Logger(DiscordService.name);
  private readonly timeoutMs: number;

  constructor(
    @Inject(DISCORD_HTTP_CLIENT)
    private readonly httpClient: AxiosInstance,
    configService: ConfigService<EnvironmentVariables, true>,
  ) {
    this.timeoutMs = configService.get('DISCORD_REQUEST_TIMEOUT_MS', { infer: true });
  }

  async sendWebhook(
    webhookUrl: string,
    payload: DiscordWebhookPayload,
  ): Promise<DiscordDeliveryResult> {
    const startedAt = Date.now();
    const maskedUrl = maskWebhookUrl(webhookUrl);

    try {
      const response = await this.httpClient.post(webhookUrl, payload, {
        headers: {
          'Content-Type': 'application/json',
        },
        timeout: this.timeoutMs,
        validateStatus: () => true,
      });

      const durationMs = Date.now() - startedAt;
      const status = response.status;

      if (status >= 200 && status < 300) {
        return {
          ok: true,
          httpStatus: status,
          durationMs,
          message: `Discord webhook delivered successfully (HTTP ${status})`,
          retryAfterSeconds: null,
        };
      }

      const retryAfterSeconds = status === 429 ? this.extractRetryAfterSeconds(response.data, response.headers) : null;
      const discordMessage = this.extractErrorDetail(response.data, response.statusText);
      const message =
        status === 429 && retryAfterSeconds !== null
          ? `Discord rate limited (HTTP 429, retry_after=${retryAfterSeconds}s): ${discordMessage}`
          : `Discord webhook failed (HTTP ${status}): ${discordMessage}`;

      this.logger.warn({ webhookUrl: maskedUrl, httpStatus: status, durationMs }, message);

      return {
        ok: false,
        httpStatus: status,
        durationMs,
        message,
        retryAfterSeconds,
      };
    } catch (error: unknown) {
      const durationMs = Date.now() - startedAt;
      const message = this.formatTransportError(error);

      this.logger.warn({ webhookUrl: maskedUrl, durationMs }, message);

      return {
        ok: false,
        httpStatus: null,
        durationMs,
        message,
        retryAfterSeconds: null,
      };
    }
  }

  private extractRetryAfterSeconds(
    data: unknown,
    headers: Record<string, unknown>,
  ): number | null {
    if (typeof data === 'object' && data !== null && 'retry_after' in data) {
      const bodyRetryAfter = Number((data as Record<string, unknown>).retry_after);
      if (Number.isFinite(bodyRetryAfter) && bodyRetryAfter > 0) {
        return bodyRetryAfter;
      }
    }

    const headerVal = headers['retry-after'] ?? headers['Retry-After'];
    if (typeof headerVal === 'string' || typeof headerVal === 'number') {
      const parsed = Number(headerVal);
      if (Number.isFinite(parsed) && parsed > 0) {
        return parsed;
      }
    }

    return null;
  }

  private extractErrorDetail(data: unknown, statusText: string): string {
    if (typeof data === 'object' && data !== null && 'message' in data) {
      const msg = (data as Record<string, unknown>).message;
      if (typeof msg === 'string' && msg.trim().length > 0) {
        return msg.trim();
      }
    }

    if (typeof data === 'string' && data.trim().length > 0) {
      return data.trim().slice(0, 300);
    }

    return statusText || 'Unknown error';
  }

  private formatTransportError(error: unknown): string {
    if (axios.isAxiosError(error)) {
      const axiosErr = error as AxiosError;
      if (axiosErr.code === 'ECONNABORTED' || axiosErr.code === 'ETIMEDOUT') {
        return `Discord webhook request timed out after ${this.timeoutMs}ms`;
      }
      return `Discord webhook network error (${axiosErr.code ?? 'UNKNOWN'}): ${axiosErr.message}`;
    }

    if (error instanceof Error) {
      return `Discord webhook unexpected error: ${error.message}`;
    }

    return 'Discord webhook unexpected error';
  }
}
