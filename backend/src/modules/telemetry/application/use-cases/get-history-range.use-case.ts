import { Inject, Injectable } from '@nestjs/common';
import { TELEMETRY_REPOSITORY, TelemetryRepository } from '../../domain/repositories/telemetry.repository';

export interface HistoryRangeDto {
  stationId: string;
  hours: number;
}

@Injectable()
export class GetHistoryRangeUseCase {
  constructor(@Inject(TELEMETRY_REPOSITORY) private readonly telemetry: TelemetryRepository) {}

  execute(stationId: string, hours = 12) {
    const to = new Date();
    const from = new Date(to.getTime() - hours * 60 * 60 * 1000);
    return this.telemetry.historyRange(stationId, from, to);
  }
}
