import { ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { RealtimeGateway } from '../../../../shared/realtime/realtime.gateway';
import { STATIONS_REPOSITORY, StationsRepository } from '../../../stations/domain/repositories/stations.repository';
import { CreateTelemetryDto } from '../../dto/create-telemetry.dto';
import { TelemetryReading } from '../../domain/entities/sensor-reading.entity';
import { TELEMETRY_REPOSITORY, TelemetryRepository } from '../../domain/repositories/telemetry.repository';
import { classifyUvRisk } from '../../domain/value-objects/uv-index.vo';

@Injectable()
export class SaveTelemetryUseCase {
  constructor(
    @Inject(TELEMETRY_REPOSITORY) private readonly telemetry: TelemetryRepository,
    @Inject(STATIONS_REPOSITORY) private readonly stations: StationsRepository,
    private readonly realtime: RealtimeGateway,
  ) {}

  async execute(dto: CreateTelemetryDto): Promise<TelemetryReading> {
    const station = await this.stations.findById(dto.stationId);
    if (!station) {
      throw new NotFoundException(`Station ${dto.stationId} is not registered.`);
    }

    if (!station.enabled) {
      throw new ForbiddenException(`Station ${dto.stationId} is disabled.`);
    }

    const uvIndex = dto.sensors.find((sensor) => sensor.type === 'uv_index')?.value;
    const reading: TelemetryReading = {
      ...dto,
      timestamp: dto.timestamp ?? new Date().toISOString(),
      riskLevel: typeof uvIndex === 'number' ? classifyUvRisk(uvIndex) : undefined,
    };

    const saved = await this.telemetry.save(reading);
    this.realtime.emitTelemetry(saved.stationId, saved);
    return saved;
  }
}
