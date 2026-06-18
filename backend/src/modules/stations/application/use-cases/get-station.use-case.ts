import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { Station } from '../../domain/entities/station.entity';
import { STATIONS_REPOSITORY, StationsRepository } from '../../domain/repositories/stations.repository';

@Injectable()
export class GetStationUseCase {
  constructor(@Inject(STATIONS_REPOSITORY) private readonly stations: StationsRepository) {}

  async execute(stationId: string): Promise<Station> {
    const station = await this.stations.findById(stationId);
    if (!station) {
      throw new NotFoundException(`Station ${stationId} not found`);
    }

    return station;
  }
}
