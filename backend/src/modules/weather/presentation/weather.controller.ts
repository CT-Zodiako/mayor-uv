import { Controller, Get, Param } from '@nestjs/common';
import { GetStationWeatherUseCase, WeatherData } from '../application/use-cases/get-station-weather.use-case';

@Controller('stations/:stationId/weather')
export class WeatherController {
  constructor(private readonly getWeather: GetStationWeatherUseCase) {}

  @Get()
  async get(@Param('stationId') stationId: string): Promise<WeatherData> {
    return this.getWeather.execute(stationId);
  }
}
