import { TelemetryReading } from '../entities/sensor-reading.entity';

export const TELEMETRY_REPOSITORY = Symbol('TELEMETRY_REPOSITORY');

export interface TelemetryRepository {
  save(reading: TelemetryReading): Promise<TelemetryReading>;
  latest(stationId: string): Promise<TelemetryReading | null>;
  history(stationId: string, limit?: number): Promise<TelemetryReading[]>;
  historyRange(stationId: string, from: Date, to: Date): Promise<TelemetryReading[]>;
}
