import { AsyncPipe, DatePipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { map, switchMap } from 'rxjs';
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
  imports: [AsyncPipe, DatePipe],
  template: `
    @if (timeline$ | async; as timeline) {
      <section class="mx-auto max-w-5xl space-y-4 px-4 pb-24 pt-4 md:pt-6">
        <div class="text-center md:text-left">
          <p class="text-xs font-semibold uppercase tracking-[0.3em] text-[#5de6ff]">Historial</p>
          <h1 class="mt-1 text-2xl font-bold text-[#d4e4fa] md:text-3xl">Últimas 12 horas</h1>
          <p class="text-sm text-[#c6c6cd]">Promedios por hora de los sensores</p>
        </div>

        <div class="relative border-l-2 border-[#45464d] pl-6">
          @for (hour of timeline; track hour.hourLabel; let last = $last) {
            <div class="relative mb-6">
              <span class="absolute -left-[31px] top-1 flex h-5 w-5 items-center justify-center rounded-full bg-[#5de6ff] text-[10px] font-bold text-[#051424]">
                {{ hour.readings.length }}
              </span>

              <article class="rounded-2xl border border-[#45464d] bg-[#122131] p-4">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <h2 class="text-lg font-bold text-[#d4e4fa]">{{ hour.hourLabel }}</h2>
                  <span class="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider" [class]="uvBadgeClass(hour.maxUv)">
                    UV máx {{ hour.maxUv.toFixed(1) }}
                  </span>
                </div>

                <div class="mt-3 grid grid-cols-3 gap-2 text-center">
                  <div class="rounded-lg bg-[#010f1f] p-2">
                    <p class="text-[10px] uppercase text-[#c6c6cd]">UV promedio</p>
                    <p class="text-lg font-bold text-[#ffb95f]">{{ hour.avgUv.toFixed(1) }}</p>
                  </div>
                  <div class="rounded-lg bg-[#010f1f] p-2">
                    <p class="text-[10px] uppercase text-[#c6c6cd]">Temp</p>
                    <p class="text-lg font-bold text-[#5de6ff]">{{ hour.avgTemp.toFixed(1) }}°</p>
                  </div>
                  <div class="rounded-lg bg-[#010f1f] p-2">
                    <p class="text-[10px] uppercase text-[#c6c6cd]">Humedad</p>
                    <p class="text-lg font-bold text-[#5de6ff]">{{ hour.avgHumidity.toFixed(0) }}%</p>
                  </div>
                </div>

                @if (hour.readings.length > 0) {
                  <div class="mt-3 text-xs text-[#c6c6cd]">
                    Primera lectura: {{ hour.readings[0].timestamp | date:'HH:mm' }}
                    · Última: {{ hour.readings[hour.readings.length - 1].timestamp | date:'HH:mm' }}
                  </div>
                }
              </article>
            </div>
          } @empty {
            <div class="rounded-2xl border border-[#45464d] bg-[#122131] p-8 text-center text-[#d4e4fa]">
              <p class="text-lg font-bold text-[#5de6ff]">Sin datos históricos</p>
              <p class="mt-2 text-sm text-[#c6c6cd]">No hay lecturas en las últimas 12 horas.</p>
            </div>
          }
        </div>
      </section>
    } @else {
      <section class="flex min-h-[60vh] flex-col items-center justify-center px-4 text-center text-[#d4e4fa]">
        <div class="rounded-2xl border border-[#45464d] bg-[#122131] p-8">
          <p class="text-xl font-bold text-[#5de6ff]">Cargando historial...</p>
        </div>
      </section>
    }
  `,
})
export class HistoryPageComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly telemetryApi = inject(TelemetryApiService);

  readonly timeline$ = this.route.paramMap.pipe(
    map((params) => params.get('stationId')!),
    switchMap((stationId) => this.telemetryApi.historyRange(stationId, 12)),
    map((readings) => this.buildTimeline(readings)),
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
        if (uv !== undefined) values.uv.push(uv);
        if (temp !== undefined) values.temp.push(temp);
        if (hum !== undefined) values.humidity.push(hum);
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
    if (value <= 2) return 'bg-emerald-500/20 text-emerald-300';
    if (value <= 5) return 'bg-yellow-400/20 text-yellow-300';
    if (value <= 7) return 'bg-orange-500/20 text-orange-300';
    if (value <= 10) return 'bg-red-500/20 text-red-300';
    return 'bg-violet-500/20 text-violet-300';
  }
}
