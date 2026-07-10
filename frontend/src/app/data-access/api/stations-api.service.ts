import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { API_BASE_URL } from '../../core/config/api.config';
import { Station } from '../models/station.model';

@Injectable({ providedIn: 'root' })
export class StationsApiService {
  private readonly http = inject(HttpClient);

  list() {
    return this.http.get<Station[]>(`${API_BASE_URL}/stations`);
  }

  findById(id: string) {
    return this.http.get<Station>(`${API_BASE_URL}/stations/${id}`);
  }
}
