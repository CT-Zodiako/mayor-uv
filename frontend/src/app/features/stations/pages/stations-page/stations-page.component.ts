import { Component, inject } from '@angular/core';
import { AsyncPipe, DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { StationsApiService } from '../../../../data-access/api/stations-api.service';
import { TelemetryApiService } from '../../../../data-access/api/telemetry-api.service';
import { Station } from '../../../../data-access/models/station.model';
import { TelemetryReading } from '../../../../data-access/models/telemetry.model';
import { combineLatest, map, Observable, of, switchMap } from 'rxjs';

interface StationCard {
  station: Station;
  reading: TelemetryReading | null;
}

@Component({
  selector: 'app-stations-page',
  imports: [AsyncPipe, DatePipe, RouterLink, MatCardModule, MatIconModule],
  template: `
    <section class="mx-auto max-w-3xl space-y-4 px-4 pb-24 pt-4">
      <div>
        <h1 class="text-2xl font-semibold text-[var(--uv-text)]">Estaciones</h1>
        <p class="text-[var(--uv-text-muted)]">Seleccioná una estación para ver sus lecturas.</p>
      </div>

      @if (cards$ | async; as cards) {
        <div class="grid gap-4">
          @for (card of cards; track card.station.id) {
            <mat-card
              class="overflow-hidden rounded-2xl border border-[var(--uv-border)] bg-[var(--uv-surface)] transition-all hover:border-[var(--uv-accent)] hover:shadow-lg"
              [style.border-left-color]="uvColor(card.reading)"
              style="border-left-width: 4px;"
            >
              <mat-card-content class="p-4">
                <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div class="flex-1">
                    <div class="flex items-center gap-2">
                      <h2 class="text-lg font-bold text-[var(--uv-text)]">{{ card.station.name }}</h2>
                      @if (card.station.enabled) {
                        <span
                          class="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[var(--uv-online)]"
                          style="background: var(--uv-online-bg)"
                        >
                          <span class="h-1.5 w-1.5 rounded-full bg-[var(--uv-online)]"></span>
                          online
                        </span>
                      } @else {
                        <span class="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[var(--uv-text-muted)] bg-[var(--uv-surface-muted)]">
                          offline
                        </span>
                      }
                    </div>
                    <p class="text-sm text-[var(--uv-text-muted)]">ID: {{ card.station.id }}</p>

                    @if (card.reading) {
                      <div class="mt-3 grid grid-cols-3 gap-2">
                        <div class="rounded-lg bg-[var(--uv-surface-muted)] p-2 text-center">
                          <p class="text-[10px] uppercase text-[var(--uv-text-muted)]">UV</p>
                          <p class="text-xl font-bold" [style.color]="uvColor(card.reading)">{{ sensorValue(card.reading, 'uv_index') ?? '--' }}</p>
                        </div>
                        <div class="rounded-lg bg-[var(--uv-surface-muted)] p-2 text-center">
                          <p class="text-[10px] uppercase text-[var(--uv-text-muted)]">Temp</p>
                          <p class="text-xl font-bold text-cyan-600 dark:text-cyan-400">{{ sensorValue(card.reading, 'temperature') ?? '--' }}°</p>
                        </div>
                        <div class="rounded-lg bg-[var(--uv-surface-muted)] p-2 text-center">
                          <p class="text-[10px] uppercase text-[var(--uv-text-muted)]">Humedad</p>
                          <p class="text-xl font-bold text-cyan-600 dark:text-cyan-400">{{ sensorValue(card.reading, 'humidity') ?? '--' }}%</p>
                        </div>
                      </div>
                      <p class="mt-2 text-xs text-[var(--uv-text-subtle)]">
                        Última lectura: {{ card.reading.timestamp | date:'dd/MM HH:mm' }}
                      </p>
                    } @else {
                      <p class="mt-3 text-sm text-[var(--uv-text-subtle)]">Sin lecturas recientes</p>
                    }
                  </div>

                  <div class="flex flex-row gap-2 sm:flex-col">
                    <a
                      [routerLink]="['/stations', card.station.id, 'dashboard']"
                      class="inline-flex items-center justify-center rounded-lg bg-[var(--uv-accent)] px-4 py-2 text-sm font-semibold text-[var(--uv-bg)] shadow-sm transition-all hover:brightness-110 hover:shadow-md active:scale-[0.98]"
                    >
                      Dashboard
                    </a>
                  </div>
                </div>
              </mat-card-content>
            </mat-card>
          } @empty {
            <div class="rounded-2xl border border-[var(--uv-border)] bg-[var(--uv-surface)] p-6 text-center">
              <p class="text-[var(--uv-text-muted)]">No hay estaciones registradas.</p>
              <p class="mt-1 text-sm text-[var(--uv-text-subtle)]">Registrá una desde el backend con POST /stations</p>
            </div>
          }
        </div>
      } @else {
        <div class="flex min-h-[40vh] items-center justify-center">
          <p class="text-[var(--uv-text-subtle)]">Cargando estaciones...</p>
        </div>
      }
    </section>
  `,
})
export class StationsPageComponent {
  private readonly stationsApi = inject(StationsApiService);
  private readonly telemetryApi = inject(TelemetryApiService);

  readonly cards$: Observable<StationCard[]> = this.stationsApi.list().pipe(
    switchMap((stations) => {
      if (stations.length === 0) return of([]);
      const requests = stations.map((station) =>
        this.telemetryApi.latest(station.id).pipe(
          map((reading) => ({ station, reading })),
        ),
      );
      return combineLatest(requests);
    }),
  );

  sensorValue(reading: TelemetryReading, type: string): number | null {
    const value = reading.sensors.find((s) => s.type === type)?.value;
    return typeof value === 'number' ? value : null;
  }

  uvColor(reading: TelemetryReading | null): string {
    if (!reading) return 'var(--uv-border)';
    const uv = this.sensorValue(reading, 'uv_index');
    if (uv === null) return 'var(--uv-border)';
    if (uv <= 2) return '#00ff88';
    if (uv <= 5) return '#ffcc00';
    if (uv <= 7) return '#ff9500';
    if (uv <= 10) return '#ff3366';
    return '#cc66ff';
  }
}
