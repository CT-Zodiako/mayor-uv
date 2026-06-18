import { Inject, Injectable } from '@nestjs/common';
import { TELEMETRY_REPOSITORY, TelemetryRepository } from '../../domain/repositories/telemetry.repository';

@Injectable()
export class GetLatestReadingUseCase {
  constructor(@Inject(TELEMETRY_REPOSITORY) private readonly telemetry: TelemetryRepository) {}

  execute(stationId: string) {
    return this.telemetry.latest(stationId);
  }
}
