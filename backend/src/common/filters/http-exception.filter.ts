import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';

interface ErrorResponseBody {
  statusCode: number;
  error: string;
  message: string;
  details?: string[];
}

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    let statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
    let error = 'Internal Server Error';
    let message = 'An unexpected error occurred';
    let details: string[] | undefined;

    if (exception instanceof HttpException) {
      statusCode = exception.getStatus();
      const exceptionResponse = exception.getResponse();

      if (typeof exceptionResponse === 'string') {
        message = exceptionResponse;
        error = HttpStatus[statusCode] ?? error;
      } else if (typeof exceptionResponse === 'object' && exceptionResponse !== null) {
        const respObj = exceptionResponse as Record<string, unknown>;
        error = typeof respObj.error === 'string' ? respObj.error : HttpStatus[statusCode] ?? error;

        if (Array.isArray(respObj.message)) {
          details = respObj.message.map((item) => String(item));
          message = 'Validation failed';
        } else if (typeof respObj.message === 'string') {
          message = respObj.message;
        }
      }
    } else if (exception instanceof Error) {
      this.logger.error(
        { err: exception, path: request.url, method: request.method },
        'Unhandled exception',
      );
    } else {
      this.logger.error(
        { exception, path: request.url, method: request.method },
        'Unhandled non-Error exception',
      );
    }

    const body: ErrorResponseBody = {
      statusCode,
      error,
      message,
      ...(details ? { details } : {}),
    };

    response.status(statusCode).json(body);
  }
}
