import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { API_BASE_URL } from '../../core/config/api.config';
import { WeatherData } from '../models/weather.model';

@Injectable({ providedIn: 'root' })
export class WeatherApiService {
  private readonly http = inject(HttpClient);

  get(stationId: string) {
    return this.http.get<WeatherData>(`${API_BASE_URL}/stations/${stationId}/weather`);
  }
}
