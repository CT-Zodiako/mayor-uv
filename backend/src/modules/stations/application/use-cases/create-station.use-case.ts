import { Inject, Injectable } from '@nestjs/common';
import { CreateStationDto } from '../../dto/create-station.dto';
import { Station } from '../../domain/entities/station.entity';
import { STATIONS_REPOSITORY, StationsRepository } from '../../domain/repositories/stations.repository';

@Injectable()
export class CreateStationUseCase {
  constructor(@Inject(STATIONS_REPOSITORY) private readonly stations: StationsRepository) {}

  execute(dto: CreateStationDto): Promise<Station> {
    return this.stations.create({
      id: dto.id,
      name: dto.name,
      sensorProfile: dto.sensorProfile,
      enabled: dto.enabled ?? true,
      location: dto.location,
      createdAt: new Date().toISOString(),
    });
  }
}
