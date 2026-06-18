import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { GetHistoryRangeUseCase } from '../application/use-cases/get-history-range.use-case';
import { GetHistoryUseCase } from '../application/use-cases/get-history.use-case';
import { GetLatestReadingUseCase } from '../application/use-cases/get-latest-reading.use-case';
import { SaveTelemetryUseCase } from '../application/use-cases/save-telemetry.use-case';
import { CreateTelemetryDto } from '../dto/create-telemetry.dto';

@Controller('stations/:stationId')
export class TelemetryController {
  constructor(
    private readonly saveTelemetry: SaveTelemetryUseCase,
    private readonly getLatest: GetLatestReadingUseCase,
    private readonly getHistory: GetHistoryUseCase,
    private readonly getHistoryRange: GetHistoryRangeUseCase,
  ) {}

  @Post('readings')
  save(@Param('stationId') stationId: string, @Body() dto: CreateTelemetryDto) {
    return this.saveTelemetry.execute({ ...dto, stationId });
  }

  @Get('latest')
  latest(@Param('stationId') stationId: string) {
    return this.getLatest.execute(stationId);
  }

  @Get('readings')
  history(@Param('stationId') stationId: string, @Query('limit') limit?: string) {
    return this.getHistory.execute(stationId, limit ? Number(limit) : 100);
  }

  @Get('readings/range')
  historyRange(@Param('stationId') stationId: string, @Query('hours') hours?: string) {
    return this.getHistoryRange.execute(stationId, hours ? Number(hours) : 12);
  }
}
