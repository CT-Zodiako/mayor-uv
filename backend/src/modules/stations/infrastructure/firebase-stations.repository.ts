import { Injectable, Logger } from '@nestjs/common';
import { FirebaseService } from '../../../shared/firebase/firebase.service';
import { Station } from '../domain/entities/station.entity';
import { StationsRepository } from '../domain/repositories/stations.repository';

@Injectable()
export class FirebaseStationsRepository implements StationsRepository {
  private readonly logger = new Logger(FirebaseStationsRepository.name);
  private readonly stations = new Map<string, Station>();

  constructor(private readonly firebase: FirebaseService) {}

  async create(station: Station): Promise<Station> {
    const normalized: Station = {
      ...station,
      enabled: station.enabled ?? true,
      createdAt: station.createdAt ?? new Date().toISOString(),
    };

    const firestore = this.firebase.firestore;
    if (!firestore) {
      return this.createInMemory(normalized);
    }

    try {
      await firestore.collection('stations').doc(normalized.id).set(this.toFirestoreData(normalized), { merge: true });
      return normalized;
    } catch (error) {
      this.logger.error(`Failed to save station to Firestore. Using in-memory fallback. ${this.formatError(error)}`);
      return this.createInMemory(normalized);
    }
  }

  async findAll(): Promise<Station[]> {
    const firestore = this.firebase.firestore;
    if (!firestore) {
      return this.findAllInMemory();
    }

    try {
      const snapshot = await firestore.collection('stations').orderBy('createdAt', 'asc').get();
      if (snapshot.empty) {
        return this.findAllInMemory();
      }

      return snapshot.docs.map((doc) => doc.data() as Station);
    } catch (error) {
      this.logger.error(`Failed to list stations from Firestore. Using in-memory fallback. ${this.formatError(error)}`);
      return this.findAllInMemory();
    }
  }

  async findById(stationId: string): Promise<Station | null> {
    const firestore = this.firebase.firestore;
    if (!firestore) {
      return this.findByIdInMemory(stationId);
    }

    try {
      const snapshot = await firestore.collection('stations').doc(stationId).get();
      if (!snapshot.exists) {
        return this.findByIdInMemory(stationId);
      }

      return snapshot.data() as Station;
    } catch (error) {
      this.logger.error(`Failed to read station from Firestore. Using in-memory fallback. ${this.formatError(error)}`);
      return this.findByIdInMemory(stationId);
    }
  }

  private toFirestoreData<T>(value: T): T {
    return JSON.parse(JSON.stringify(value)) as T;
  }

  private createInMemory(station: Station): Station {
    this.stations.set(station.id, station);
    return station;
  }

  private findAllInMemory(): Station[] {
    return Array.from(this.stations.values());
  }

  private findByIdInMemory(stationId: string): Station | null {
    return this.stations.get(stationId) ?? null;
  }

  private formatError(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }
}
