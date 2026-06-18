import { Station } from '../entities/station.entity';

export const STATIONS_REPOSITORY = Symbol('STATIONS_REPOSITORY');

export interface StationsRepository {
  create(station: Station): Promise<Station>;
  findAll(): Promise<Station[]>;
  findById(stationId: string): Promise<Station | null>;
}
