import { AsyncPipe, DatePipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { combineLatest, map, switchMap } from 'rxjs';
import { StationsApiService } from '../../../../data-access/api/stations-api.service';
import { TelemetryApiService } from '../../../../data-access/api/telemetry-api.service';
import { TelemetryReading } from '../../../../data-access/models/telemetry.model';

interface TimelineHour {
  hourLabel: string;
  readings: TelemetryReading[];
  avgUv: number;
  avgTemp: number;
  avgHumidity: number;
  maxUv: number;
  minUv: number;
}

@Component({
  selector: 'app-history-page',
  imports: [AsyncPipe, DatePipe, RouterLink],
  template: `
    @if (vm$ | async; as vm) {
      <section class="mx-auto max-w-5xl space-y-4 px-4 pb-24 pt-4 md:pt-6">
        <div class="flex flex-col items-center justify-between gap-2 md:flex-row md:items-end">
          <div class="text-center md:text-left">
            <p class="text-xs font-semibold uppercase tracking-[0.3em] text-[var(--uv-accent)]">Historial</p>
            <h1 class="mt-1 text-2xl font-bold text-[var(--uv-text)] md:text-3xl">
              {{ vm.station?.name ?? 'Estación ' + vm.stationId }}
            </h1>
            <p class="text-sm text-[var(--uv-text-muted)]">Últimas 12 horas · promedios por hora</p>
          </div>
          <a routerLink="/stations" class="rounded border border-[var(--uv-border)] bg-[var(--uv-surface)] px-3 py-1.5 text-sm text-[var(--uv-text-muted)] transition-colors hover:border-[var(--uv-accent)] hover:text-[var(--uv-accent)]">
            Cambiar estación
          </a>
        </div>

        <div class="relative border-l-2 border-[var(--uv-border)] pl-6">
          @for (hour of vm.timeline; track hour.hourLabel; let last = $last) {
            <div class="relative mb-6">
              <span class="absolute -left-[31px] top-1 flex h-5 w-5 items-center justify-center rounded-full bg-[var(--uv-accent)] text-[10px] font-bold text-[var(--uv-bg)]">
                {{ hour.readings.length }}
              </span>

              <article class="rounded-2xl border border-[var(--uv-border)] bg-[var(--uv-surface-elevated)] p-4">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <h2 class="text-lg font-bold text-[var(--uv-text)]">{{ hour.hourLabel }}</h2>
                  <span class="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider" [class]="uvBadgeClass(hour.maxUv)">
                    UV máx {{ hour.maxUv.toFixed(1) }}
                  </span>
                </div>

                <div class="mt-3 grid grid-cols-3 gap-2 text-center">
                  <div class="rounded-lg bg-[var(--uv-surface-muted)] p-2">
                    <p class="text-[10px] uppercase text-[var(--uv-text-muted)]">UV promedio</p>
                    <p class="text-lg font-bold text-amber-500 dark:text-amber-400">{{ hour.avgUv.toFixed(1) }}</p>
                  </div>
                  <div class="rounded-lg bg-[var(--uv-surface-muted)] p-2">
                    <p class="text-[10px] uppercase text-[var(--uv-text-muted)]">Temp</p>
                    <p class="text-lg font-bold text-cyan-600 dark:text-cyan-400">{{ hour.avgTemp.toFixed(1) }}°</p>
                  </div>
                  <div class="rounded-lg bg-[var(--uv-surface-muted)] p-2">
                    <p class="text-[10px] uppercase text-[var(--uv-text-muted)]">Humedad</p>
                    <p class="text-lg font-bold text-cyan-600 dark:text-cyan-400">{{ hour.avgHumidity.toFixed(0) }}%</p>
                  </div>
                </div>

                @if (hour.readings.length > 0) {
                  <div class="mt-3 text-xs text-[var(--uv-text-muted)]">
                    Primera lectura: {{ hour.readings[0].timestamp | date:'HH:mm' }}
                    · Última: {{ hour.readings[hour.readings.length - 1].timestamp | date:'HH:mm' }}
                  </div>
                }
              </article>
            </div>
          } @empty {
            <div class="rounded-2xl border border-[var(--uv-border)] bg-[var(--uv-surface-elevated)] p-8 text-center text-[var(--uv-text)]">
              <p class="text-lg font-bold text-[var(--uv-accent)]">Sin datos históricos</p>
              <p class="mt-2 text-sm text-[var(--uv-text-muted)]">No hay lecturas en las últimas 12 horas.</p>
            </div>
          }
        </div>
      </section>
    } @else {
      <section class="flex min-h-[60vh] flex-col items-center justify-center px-4 text-center text-[var(--uv-text-subtle)]">
        <div class="rounded-2xl border border-[var(--uv-border)] bg-[var(--uv-surface-elevated)] p-8">
          <p class="text-xl font-bold text-[var(--uv-accent)]">Cargando historial...</p>
        </div>
      </section>
    }
  `,
})
export class HistoryPageComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly telemetryApi = inject(TelemetryApiService);
  private readonly stationsApi = inject(StationsApiService);

  readonly vm$ = this.route.paramMap.pipe(
    map((params) => params.get('stationId')!),
    switchMap((stationId) =>
      combineLatest({
        stationId: [stationId],
        station: this.stationsApi.findById(stationId),
        timeline: this.telemetryApi.historyRange(stationId, 12).pipe(
          map((readings) => this.buildTimeline(readings)),
        ),
      }),
    ),
    map((result) => ({
      stationId: result.stationId[0],
      station: result.station,
      timeline: result.timeline,
    })),
  );

  private buildTimeline(readings: TelemetryReading[]): TimelineHour[] {
    const grouped = new Map<string, TelemetryReading[]>();

    for (const reading of readings) {
      const date = reading.timestamp ? new Date(reading.timestamp) : new Date();
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}T${String(date.getHours()).padStart(2, '0')}`;
      const list = grouped.get(key) ?? [];
      list.push(reading);
      grouped.set(key, list);
    }

    const sortedKeys = Array.from(grouped.keys()).sort();
    return sortedKeys.map((key) => {
      const items = grouped.get(key)!;
      const values = {
        uv: [] as number[],
        temp: [] as number[],
        humidity: [] as number[],
      };

      for (const item of items) {
        const uv = item.sensors.find((s) => s.type === 'uv_index')?.value;
        const temp = item.sensors.find((s) => s.type === 'temperature')?.value;
        const hum = item.sensors.find((s) => s.type === 'humidity')?.value;
        if (uv != null) values.uv.push(uv);
        if (temp != null) values.temp.push(temp);
        if (hum != null) values.humidity.push(hum);
      }

      const date = new Date(`${key}:00:00`);
      const hourLabel = date.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', hour12: true });

      return {
        hourLabel,
        readings: items,
        avgUv: values.uv.length ? values.uv.reduce((a, b) => a + b, 0) / values.uv.length : 0,
        avgTemp: values.temp.length ? values.temp.reduce((a, b) => a + b, 0) / values.temp.length : 0,
        avgHumidity: values.humidity.length ? values.humidity.reduce((a, b) => a + b, 0) / values.humidity.length : 0,
        maxUv: values.uv.length ? Math.max(...values.uv) : 0,
        minUv: values.uv.length ? Math.min(...values.uv) : 0,
      };
    });
  }

  uvBadgeClass(value: number): string {
    if (value <= 2) return 'bg-emerald-500/15 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300';
    if (value <= 5) return 'bg-yellow-400/20 text-yellow-700 dark:bg-yellow-400/25 dark:text-yellow-300';
    if (value <= 7) return 'bg-orange-500/15 text-orange-700 dark:bg-orange-500/20 dark:text-orange-300';
    if (value <= 10) return 'bg-red-500/15 text-red-700 dark:bg-red-500/20 dark:text-red-300';
    return 'bg-violet-500/15 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300';
  }
}
