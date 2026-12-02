import { Controller, Get, Query } from '@nestjs/common';
import { DashboardService, DashboardSummaryResponse } from './dashboard.service';
import { DashboardQueryDto } from './dto/dashboard-query.dto';

@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get('summary')
  getSummary(@Query() query: DashboardQueryDto): Promise<DashboardSummaryResponse> {
    return this.dashboardService.getSummary(query.range);
  }
}
