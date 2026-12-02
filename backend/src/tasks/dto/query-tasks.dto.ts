import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { TaskStatus } from '../entities/task.entity';

export type LastRunStatusFilter = 'success' | 'failed' | 'never';

export class QueryTasksDto {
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
  @IsIn(['active', 'paused'])
  status?: TaskStatus;

  @IsOptional()
  @IsIn(['success', 'failed', 'never'])
  lastRunStatus?: LastRunStatusFilter;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  search?: string;
}
