import { Injectable, NotFoundException } from '@nestjs/common';
import { TelemetryRepository, TELEMETRY_REPOSITORY } from '../../../telemetry/domain/repositories/telemetry.repository';
import { OpenWeatherService } from '../../infrastructure/openweather.service';
import { Inject } from '@nestjs/common';

export interface WeatherData {
  summary: string;
  description: string;
  iconUrl?: string;
  cloudiness: number;
  temperature: number;
  humidity: number;
  pressure: number;
  windSpeed: number;
  visibility: number;
  location: { lat: number; lng: number };
  city: string | null;
  country: string | null;
  updatedAt: string;
}

@Injectable()
export class GetStationWeatherUseCase {
  constructor(
    @Inject(TELEMETRY_REPOSITORY) private readonly telemetry: TelemetryRepository,
    private readonly openWeather: OpenWeatherService,
  ) {}

  async execute(stationId: string): Promise<WeatherData> {
    const latest = await this.telemetry.latest(stationId);
    if (!latest) {
      throw new NotFoundException(`No telemetry found for station ${stationId}`);
    }

    const latSensor = latest.sensors.find((s) => s.type === 'gps_latitude');
    const lngSensor = latest.sensors.find((s) => s.type === 'gps_longitude');

    const lat = latSensor?.value ?? latest.location?.lat;
    const lng = lngSensor?.value ?? latest.location?.lng;

    if (lat === undefined || lng === undefined) {
      throw new NotFoundException(`Station ${stationId} has no GPS coordinates yet.`);
    }

    return this.openWeather.getCurrentWeather(lat, lng);
  }
}
