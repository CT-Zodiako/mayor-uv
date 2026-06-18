import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { io } from 'socket.io-client';
import { REALTIME_URL } from '../../core/config/api.config';
import { TelemetryReading } from '../models/telemetry.model';

@Injectable({ providedIn: 'root' })
export class TelemetrySocketService {
  private readonly socket = io(REALTIME_URL, { autoConnect: false });

  connect() {
    if (!this.socket.connected) {
      this.socket.connect();
    }
  }

  stationTelemetry(stationId: string): Observable<TelemetryReading> {
    this.connect();
    return new Observable<TelemetryReading>((subscriber) => {
      const event = `stations/${stationId}/telemetry`;
      this.socket.on(event, (reading: TelemetryReading) => subscriber.next(reading));
      return () => this.socket.off(event);
    });
  }
}
