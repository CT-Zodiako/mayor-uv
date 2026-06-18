import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { CreateStationUseCase } from '../application/use-cases/create-station.use-case';
import { GetStationUseCase } from '../application/use-cases/get-station.use-case';
import { GetStationsUseCase } from '../application/use-cases/get-stations.use-case';
import { CreateStationDto } from '../dto/create-station.dto';

@Controller('stations')
export class StationsController {
  constructor(
    private readonly createStation: CreateStationUseCase,
    private readonly getStations: GetStationsUseCase,
    private readonly getStation: GetStationUseCase,
  ) {}

  @Get()
  findAll() {
    return this.getStations.execute();
  }

  @Post()
  create(@Body() dto: CreateStationDto) {
    return this.createStation.execute(dto);
  }

  @Get(':stationId')
  findOne(@Param('stationId') stationId: string) {
    return this.getStation.execute(stationId);
  }
}
