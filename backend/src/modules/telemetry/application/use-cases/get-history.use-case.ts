import { Inject, Injectable } from '@nestjs/common';
import { TELEMETRY_REPOSITORY, TelemetryRepository } from '../../domain/repositories/telemetry.repository';

@Injectable()
export class GetHistoryUseCase {
  constructor(@Inject(TELEMETRY_REPOSITORY) private readonly telemetry: TelemetryRepository) {}

  execute(stationId: string, limit = 100) {
    return this.telemetry.history(stationId, limit);
  }
}
