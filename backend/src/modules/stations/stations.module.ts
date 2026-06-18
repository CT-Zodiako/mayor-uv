import { Module } from '@nestjs/common';
import { CreateStationUseCase } from './application/use-cases/create-station.use-case';
import { GetStationUseCase } from './application/use-cases/get-station.use-case';
import { GetStationsUseCase } from './application/use-cases/get-stations.use-case';
import { STATIONS_REPOSITORY } from './domain/repositories/stations.repository';
import { FirebaseStationsRepository } from './infrastructure/firebase-stations.repository';
import { StationsController } from './presentation/stations.controller';

@Module({
  controllers: [StationsController],
  providers: [
    CreateStationUseCase,
    GetStationUseCase,
    GetStationsUseCase,
    { provide: STATIONS_REPOSITORY, useClass: FirebaseStationsRepository },
  ],
  exports: [STATIONS_REPOSITORY],
})
export class StationsModule {}
