import { Type } from 'class-transformer';
import { IsIn, IsInt, IsISO8601, IsOptional, IsUUID, Max, Min } from 'class-validator';
import { TaskLogStatus } from '../entities/task-log.entity';

export class QueryTaskLogsDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 20;

  @IsOptional()
  @IsIn(['success', 'failed', 'retrying'])
  status?: TaskLogStatus;
}

export class QueryLogsDto extends QueryTaskLogsDto {
  @IsOptional()
  @IsUUID()
  taskId?: string;

  @IsOptional()
  @IsISO8601()
  from?: string;

  @IsOptional()
  @IsISO8601()
  to?: string;
}
