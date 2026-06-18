import { Inject, Injectable } from '@nestjs/common';
import { STATIONS_REPOSITORY, StationsRepository } from '../../domain/repositories/stations.repository';

@Injectable()
export class GetStationsUseCase {
  constructor(@Inject(STATIONS_REPOSITORY) private readonly stations: StationsRepository) {}

  execute() {
    return this.stations.findAll();
  }
}
