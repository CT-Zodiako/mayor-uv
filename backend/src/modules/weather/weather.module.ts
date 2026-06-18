import { HttpModule } from '@nestjs/axios';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TelemetryModule } from '../telemetry/telemetry.module';
import { WeatherController } from './presentation/weather.controller';
import { OpenWeatherService } from './infrastructure/openweather.service';
import { GetStationWeatherUseCase } from './application/use-cases/get-station-weather.use-case';

@Module({
  imports: [ConfigModule, HttpModule, TelemetryModule],
  controllers: [WeatherController],
  providers: [OpenWeatherService, GetStationWeatherUseCase],
  exports: [GetStationWeatherUseCase],
})
export class WeatherModule {}
