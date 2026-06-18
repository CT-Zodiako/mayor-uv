import { Injectable, Logger } from '@nestjs/common';
import { FirebaseService } from '../../../shared/firebase/firebase.service';
import { TelemetryReading } from '../domain/entities/sensor-reading.entity';
import { TelemetryRepository } from '../domain/repositories/telemetry.repository';

@Injectable()
export class FirebaseTelemetryRepository implements TelemetryRepository {
  private readonly logger = new Logger(FirebaseTelemetryRepository.name);
  private readonly readings = new Map<string, TelemetryReading[]>();

  constructor(private readonly firebase: FirebaseService) {}

  async save(reading: TelemetryReading): Promise<TelemetryReading> {
    const normalized: TelemetryReading = {
      ...reading,
      timestamp: reading.timestamp ?? new Date().toISOString(),
    };

    const firestore = this.firebase.firestore;
    if (!firestore) {
      return this.saveInMemory(normalized);
    }

    try {
      await firestore
        .collection('stations')
        .doc(normalized.stationId)
        .collection('readings')
        .add(this.toFirestoreData({ ...normalized, createdAt: new Date().toISOString() }));

      return normalized;
    } catch (error) {
      this.logger.error(`Failed to save telemetry to Firestore. Using in-memory fallback. ${this.formatError(error)}`);
      return this.saveInMemory(normalized);
    }
  }

  async latest(stationId: string): Promise<TelemetryReading | null> {
    const firestore = this.firebase.firestore;
    if (!firestore) {
      return this.latestInMemory(stationId);
    }

    try {
      const snapshot = await firestore
        .collection('stations')
        .doc(stationId)
        .collection('readings')
        .orderBy('timestamp', 'desc')
        .limit(1)
        .get();

      if (snapshot.empty) {
        return this.latestInMemory(stationId);
      }

      return snapshot.docs[0].data() as TelemetryReading;
    } catch (error) {
      this.logger.error(`Failed to read latest telemetry from Firestore. Using in-memory fallback. ${this.formatError(error)}`);
      return this.latestInMemory(stationId);
    }
  }

  async history(stationId: string, limit = 100): Promise<TelemetryReading[]> {
    const safeLimit = Math.min(Math.max(limit, 1), 500);
    const firestore = this.firebase.firestore;

    if (!firestore) {
      return this.historyInMemory(stationId, safeLimit);
    }

    try {
      const snapshot = await firestore
        .collection('stations')
        .doc(stationId)
        .collection('readings')
        .orderBy('timestamp', 'desc')
        .limit(safeLimit)
        .get();

      if (snapshot.empty) {
        return this.historyInMemory(stationId, safeLimit);
      }

      return snapshot.docs.map((doc) => doc.data() as TelemetryReading).reverse();
    } catch (error) {
      this.logger.error(`Failed to read telemetry history from Firestore. Using in-memory fallback. ${this.formatError(error)}`);
      return this.historyInMemory(stationId, safeLimit);
    }
  }

  async historyRange(stationId: string, from: Date, to: Date): Promise<TelemetryReading[]> {
    const firestore = this.firebase.firestore;

    if (!firestore) {
      return this.historyRangeInMemory(stationId, from, to);
    }

    try {
      const snapshot = await firestore
        .collection('stations')
        .doc(stationId)
        .collection('readings')
        .where('timestamp', '>=', from.toISOString())
        .where('timestamp', '<=', to.toISOString())
        .orderBy('timestamp', 'asc')
        .get();

      if (snapshot.empty) {
        return this.historyRangeInMemory(stationId, from, to);
      }

      return snapshot.docs.map((doc) => doc.data() as TelemetryReading);
    } catch (error) {
      this.logger.error(`Failed to read telemetry range from Firestore. Using in-memory fallback. ${this.formatError(error)}`);
      return this.historyRangeInMemory(stationId, from, to);
    }
  }

  private toFirestoreData<T>(value: T): T {
    return JSON.parse(JSON.stringify(value)) as T;
  }

  private saveInMemory(reading: TelemetryReading): TelemetryReading {
    const stationReadings = this.readings.get(reading.stationId) ?? [];
    stationReadings.push(reading);
    this.readings.set(reading.stationId, stationReadings);
    return reading;
  }

  private latestInMemory(stationId: string): TelemetryReading | null {
    const stationReadings = this.readings.get(stationId) ?? [];
    return stationReadings.at(-1) ?? null;
  }

  private historyInMemory(stationId: string, limit: number): TelemetryReading[] {
    const stationReadings = this.readings.get(stationId) ?? [];
    return stationReadings.slice(-limit);
  }

  private historyRangeInMemory(stationId: string, from: Date, to: Date): TelemetryReading[] {
    const stationReadings = this.readings.get(stationId) ?? [];
    return stationReadings.filter((reading) => {
      const timestamp = reading.timestamp ? new Date(reading.timestamp).getTime() : 0;
      return timestamp >= from.getTime() && timestamp <= to.getTime();
    });
  }

  private formatError(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }
}
