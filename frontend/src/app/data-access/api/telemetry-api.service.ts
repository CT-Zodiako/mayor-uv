import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { API_BASE_URL } from '../../core/config/api.config';
import { TelemetryReading } from '../models/telemetry.model';

@Injectable({ providedIn: 'root' })
export class TelemetryApiService {
  private readonly http = inject(HttpClient);

  latest(stationId: string) {
    return this.http.get<TelemetryReading>(`${API_BASE_URL}/stations/${stationId}/latest`);
  }

  history(stationId: string, limit = 100) {
    return this.http.get<TelemetryReading[]>(`${API_BASE_URL}/stations/${stationId}/readings`, {
      params: { limit },
    });
  }

  historyRange(stationId: string, hours = 12) {
    return this.http.get<TelemetryReading[]>(`${API_BASE_URL}/stations/${stationId}/readings/range`, {
      params: { hours },
    });
  }
}
