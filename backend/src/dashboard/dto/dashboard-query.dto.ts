import { IsIn, IsOptional } from 'class-validator';

export type DashboardRange = '24h' | '7d';

export class DashboardQueryDto {
  @IsOptional()
  @IsIn(['24h', '7d'])
  range: DashboardRange = '24h';
}
