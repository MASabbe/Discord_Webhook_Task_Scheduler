import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { QueryLogsDto, QueryTaskLogsDto } from './dto/query-logs.dto';
import { LogsService, PaginatedLogsResponse } from './logs.service';

@Controller()
export class LogsController {
  constructor(private readonly logsService: LogsService) {}

  @Get('logs')
  findAll(@Query() query: QueryLogsDto): Promise<PaginatedLogsResponse> {
    return this.logsService.findAll(query);
  }

  @Get('tasks/:id/logs')
  findByTask(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Query() query: QueryTaskLogsDto,
  ): Promise<PaginatedLogsResponse> {
    return this.logsService.findByTask(id, query);
  }
}
