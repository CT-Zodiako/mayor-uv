import { AsyncPipe, DatePipe, DecimalPipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { catchError, EMPTY, map, merge, startWith, switchMap, tap } from 'rxjs';
import { SensorValue, TelemetryReading } from '../../../../data-access/models/telemetry.model';
import { WeatherData } from '../../../../data-access/models/weather.model';
import { TelemetryApiService } from '../../../../data-access/api/telemetry-api.service';
import { WeatherApiService } from '../../../../data-access/api/weather-api.service';
import { TelemetrySocketService } from '../../../../data-access/realtime/telemetry-socket.service';
import { UvAlertService } from '../../../../core/services/uv-alert.service';
import { MonitorCellComponent, MonitorCellInfo } from '../../../../shared/components/monitor-cell/monitor-cell.component';

interface UvRangeInfo {
  max: number;
  label: string;
  color: string;
  bg: string;
  text: string;
  description: string;
  protection: string;
}

interface TimelineHour {
  hourLabel: string;
  readings: TelemetryReading[];
  avgUv: number;
  avgTemp: number;
  avgHumidity: number;
  maxUv: number;
  minUv: number;
}

const UV_RANGES: UvRangeInfo[] = [
  { max: 2, label: 'BAJO', color: '#00ff88', bg: 'rgba(0,255,136,0.15)', text: '#00ff88', description: 'Riesgo mínimo.', protection: 'Sin protección especial.' },
  { max: 5, label: 'MODERADO', color: '#ffcc00', bg: 'rgba(255,204,0,0.15)', text: '#ffcc00', description: 'Riesgo moderado.', protection: 'SPF 30+, sombrero y lentes.' },
  { max: 7, label: 'ALTO', color: '#ff9500', bg: 'rgba(255,149,0,0.15)', text: '#ff9500', description: 'Daño en 15-25 min.', protection: 'Evitar sol 10am-4pm. SPF 30+.' },
  { max: 10, label: 'MUY ALTO', color: '#ff3366', bg: 'rgba(255,51,102,0.15)', text: '#ff3366', description: 'Daño en 10-15 min.', protection: 'Protección total. SPF 50+.' },
  { max: 999, label: 'EXTREMO', color: '#cc66ff', bg: 'rgba(204,102,255,0.15)', text: '#cc66ff', description: 'Daño en <10 min.', protection: 'Evitar exposición.' },
];

const SENSOR_INFO: Record<string, MonitorCellInfo> = {
  temperature: {
    title: 'Temperatura del aire 🌡',
    meaning: 'Es el calor que siente el cuerpo en el ambiente. Te ayuda a saber si hace frío, calor o está agradable.',
    normalRange: 'Generalmente se siente cómodo entre 18 °C y 26 °C.',
    alert: 'Cuando pasa los 35 °C, el calor puede ser peligroso si se está mucho tiempo al sol.',
    source: 'Sensor DHT',
  },
  humidity: {
    title: 'Humedad del aire 💧',
    meaning: 'Es la cantidad de vapor de agua que hay en el aire. Una humedad alta hace que se sienta más calor.',
    normalRange: 'El confort está entre 40 % y 60 %.',
    alert: 'Por debajo de 30 % puede resecar la piel. Por encima de 70 % aumenta la sensación térmica.',
    source: 'Sensor DHT',
  },
  light: {
    title: 'Luz ambiental 💡',
    meaning: 'Mide la cantidad de luz visible en el lugar. Sirve para saber si hay sol directo, sombra o está nublado.',
    normalRange: 'Interiores: 50–500. Nublado: 1.000–3.000. Sol directo: más de 3.000.',
    alert: 'Si hay poca luz pero el UV es alto, la estación podría estar a la sombra.',
    source: 'Sensor TEMT6000',
  },
  pressure: {
    title: 'Presión atmosférica 〰',
    meaning: 'Es el peso del aire sobre nosotros. Los cambios bruscos ayudan a predecir si se viene una tormenta.',
    normalRange: 'Al nivel del mar, lo normal es alrededor de 1.013 hPa.',
    alert: 'Si baja rápidamente, puede indicar que se acerca una tormenta.',
    source: 'Sensor BME280',
  },
  uv_raw: {
    title: 'Señal UV cruda ☀️',
    meaning: 'Es el valor interno que el sensor de UV lee antes de convertirse en índice. No es la medida final.',
    normalRange: 'Depende de la calibración del sensor.',
    alert: 'Se usa solo para cálculos internos del sistema.',
    source: 'Sensor ML8511',
  },
  uv_voltage: {
    title: 'Voltaje del sensor UV ⚡',
    meaning: 'Es la electricidad que genera el sensor según la luz UV que recibe. Con ese valor se calcula el índice UV.',
    normalRange: 'Típico entre 0.8 V y 2.5 V cuando hay luz UV.',
    alert: 'A mayor voltaje, mayor radiación UV.',
    source: 'Sensor ML8511',
  },
  uv_index: {
    title: 'Índice UV 🌞',
    meaning: 'Escala de la OMS que indica el riesgo de daño al sol. A mayor número, mayor riesgo para la piel y ojos.',
    normalRange: '0–2 bajo · 3–5 moderado · 6–7 alto · 8–10 muy alto · 11+ extremo.',
    alert: 'A partir de 3 se recomienda protector solar. A partir de 8, riesgo elevado.',
    source: 'Calculado desde el sensor ML8511',
  },
  gps: {
    title: 'Ubicación GPS 🛰',
    meaning: 'Muestra dónde está instalada la estación usando satélites. Sirve para saber la ubicación exacta.',
    normalRange: 'Latitud y longitud válidas cuando hay varios satélites visibles.',
    alert: 'Si hay pocos satélites, la ubicación puede ser menos precisa.',
    source: 'Módulo GPS NEO-6M',
  },
  weather: {
    title: 'Clima local 🌤',
    meaning: 'Información del clima actual obtenida de internet para la zona donde está la estación.',
    normalRange: 'Se actualiza según las condiciones del lugar.',
    alert: 'Son datos de referencia externos, no mediciones locales.',
    source: 'OpenWeather API',
  },
};

const ICON_BY_TITLE: Record<string, string> = {
  'Temperatura del aire 🌡': '🌡',
  'Humedad del aire 💧': '💧',
  'Luz ambiental 💡': '💡',
  'Presión atmosférica 〰': '〰',
  'Señal UV cruda ☀️': '☀️',
  'Voltaje del sensor UV ⚡': '⚡',
  'Índice UV 🌞': '🌞',
  'Ubicación GPS 🛰': '🛰',
  'Clima local 🌤': '🌤',
};

@Component({
  selector: 'app-dashboard-page',
  imports: [AsyncPipe, DatePipe, DecimalPipe, MonitorCellComponent],
  template: `
    @if (reading$ | async; as reading) {
      @let uv = uvSensor(reading);
      @let uvValue = uv?.value ?? 0;
      @let info = uvInfo(uvValue);
      @let timeline = timeline$ | async;

      <section class="mx-auto max-w-7xl space-y-3 px-3 pb-24 pt-3 md:pt-4">
        <!-- Header monitor -->
        <div class="flex items-center justify-between rounded border border-[var(--uv-border-subtle)] bg-[var(--uv-surface)] px-3 py-2 font-mono text-xs tracking-wider text-[var(--uv-text-subtle)]">
          <div class="flex items-center gap-3">
            <span class="text-[var(--uv-accent)]">UV STATION MONITOR</span>
            <span class="rounded px-2 py-0.5 text-[var(--uv-online)]" style="background: var(--uv-online-bg)">● ONLINE</span>
            <span>ST: {{ reading.stationId }}</span>
          </div>
          <div class="flex items-center gap-3">
            <span>{{ reading.timestamp | date:'HH:mm:ss' }}</span>
            <span>{{ reading.timestamp | date:'dd/MM/yy' }}</span>
          </div>
        </div>

        <!-- UV INDEX hero -->
        <article
          class="col-span-2 row-span-2 rounded border-2 p-4 md:p-5"
          [style.border-color]="info.color"
          [style.background]="info.bg"
          (click)="openModal(SENSOR_INFO['uv_index'])"
        >
          <div class="flex items-start justify-between">
            <span class="font-mono text-xs uppercase tracking-widest" [style.color]="info.text">UV INDEX</span>
            <span class="rounded px-2 py-0.5 font-mono text-[10px] font-bold uppercase" [style.background]="info.color" style="color:#000">{{ info.label }}</span>
          </div>
          <div class="mt-2 flex items-baseline gap-3">
            <span class="text-7xl font-black tracking-tighter text-[var(--uv-text)] md:text-8xl">{{ formatValue(uvValue) }}</span>
            <span class="text-2xl font-mono" [style.color]="info.text">UV</span>
          </div>
          <div class="mt-3 h-2 w-full overflow-hidden rounded bg-[var(--uv-text)]/30">
            <div class="h-full rounded bg-gradient-to-r from-[#00ff88] via-[#ffcc00] via-[#ff9500] via-[#ff3366] to-[#cc66ff]" [style.width.%]="uvBar(uvValue)"></div>
          </div>
          <div class="mt-3 font-mono text-xs leading-relaxed" [style.color]="info.text">
            {{ info.protection }}
          </div>
          <span class="absolute right-3 top-3 text-[10px] text-[var(--uv-text-subtle)]">ℹ</span>
        </article>

        <!-- UV Scale / OMS reference below UV INDEX -->
        <article class="rounded border border-[var(--uv-border-subtle)] bg-[var(--uv-surface)] p-4">
          <p class="font-mono text-xs tracking-widest text-[var(--uv-text-subtle)]">ESCALA UV / OMS</p>
          <div class="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
            @for (range of uvRanges; track range.label) {
              <div class="rounded bg-[var(--uv-surface-muted)] p-2">
                <div class="flex items-center gap-2">
                  <span class="h-2.5 w-2.5 rounded-full" [style.background]="range.color"></span>
                  <span class="font-mono text-xs font-bold" [style.color]="range.text">{{ range.label }}</span>
                  <span class="ml-auto font-mono text-[10px] text-[var(--uv-text-subtle)]">≤{{ range.max > 10 ? '11+' : range.max }}</span>
                </div>
                <p class="mt-1 text-[10px] leading-relaxed text-[var(--uv-text-muted)]">{{ range.protection }}</p>
              </div>
            }
          </div>
        </article>

        <!-- Main monitor grid -->
        <div class="grid grid-cols-2 gap-2 md:grid-cols-4 md:gap-3">
          <app-monitor-cell
            title="TEMP"
            unit="°C"
            [value]="sensor(reading,'temperature')?.value"
            [status]="sensor(reading,'temperature')?.status"
            icon="🌡"
            color="#00f0ff"
            sparkline="temp"
            description="DHT"
            [info]="SENSOR_INFO['temperature']"
            (open)="openModal($event)"
          />

          <app-monitor-cell
            title="HUM"
            unit="%"
            [value]="sensor(reading,'humidity')?.value"
            [status]="sensor(reading,'humidity')?.status"
            icon="💧"
            color="#00f0ff"
            sparkline="humidity"
            description="DHT"
            [info]="SENSOR_INFO['humidity']"
            (open)="openModal($event)"
          />

          <app-monitor-cell
            title="LIGHT"
            unit="adc"
            [value]="sensor(reading,'ambient_light_raw')?.value"
            [status]="sensor(reading,'ambient_light_raw')?.status"
            icon="💡"
            color="#ffcc00"
            sparkline="light"
            description="TEMT6000"
            [info]="SENSOR_INFO['light']"
            (open)="openModal($event)"
          />

          @if (sensor(reading,'pressure')) {
            <app-monitor-cell
              title="PRES"
              unit="hPa"
              [value]="sensor(reading,'pressure')?.value"
              [status]="sensor(reading,'pressure')?.status"
              icon="〰"
              color="#cc66ff"
              sparkline="pressure"
              description="BME280"
              [info]="SENSOR_INFO['pressure']"
              (open)="openModal($event)"
            />
          } @else {
            <app-monitor-cell
              title="PRES"
              unit="hPa"
              [value]="undefined"
              [status]="'disconnected'"
              icon="〰"
              color="#555"
              sparkline="pressure"
              description="BME280 no detectado"
              [info]="SENSOR_INFO['pressure']"
              (open)="openModal($event)"
            />
          }

          <!-- GPS -->
          <button
            type="button"
            (click)="openModal(SENSOR_INFO['gps'])"
            class="col-span-2 rounded border border-[var(--uv-border-subtle)] bg-[var(--uv-surface-elevated)] p-3 text-left transition-colors hover:border-[var(--uv-accent)] active:scale-[0.98] md:col-span-1"
          >
            <div class="flex items-center justify-between">
              <span class="font-mono text-xs tracking-widest text-[var(--uv-text-subtle)]">GPS</span>
              <span class="text-sm">🛰</span>
            </div>
            <div class="mt-2 space-y-1 font-mono text-sm text-[var(--uv-accent)]">
              <div class="flex justify-between"><span class="text-[var(--uv-text-subtle)]">LAT</span><span>{{ formatValue(gpsLatitude(reading)) }}</span></div>
              <div class="flex justify-between"><span class="text-[var(--uv-text-subtle)]">LON</span><span>{{ formatValue(gpsLongitude(reading)) }}</span></div>
              <div class="flex justify-between"><span class="text-[var(--uv-text-subtle)]">SAT</span><span>{{ formatValue(sensor(reading,'gps_satellites')?.value) }}</span></div>
            </div>
            <span class="absolute right-3 top-3 text-[10px] text-[var(--uv-text-subtle)]">ℹ</span>
          </button>

          <!-- Weather -->
          @if (weather$ | async; as weather) {
            <button
              type="button"
              (click)="openModal(SENSOR_INFO['weather'])"
              class="col-span-2 rounded border border-[var(--uv-border-subtle)] bg-[var(--uv-surface-elevated)] p-3 text-left transition-colors hover:border-[var(--uv-accent)] active:scale-[0.98] md:col-span-1"
            >
              <div class="flex items-start justify-between">
                <div class="flex flex-col">
                    <span class="font-mono text-xs tracking-widest text-[var(--uv-text-subtle)]">CLIMA · {{ weather.city }}</span>
                    <span class="mt-0.5 text-sm font-bold text-[var(--uv-accent)]">{{ weather.summary }}</span>
                    <span class="text-[10px] text-[var(--uv-text-muted)]">{{ weather.description }}</span>
                  </div>
                @if (weather.iconUrl) {<img [src]="weather.iconUrl" class="h-8 w-8" alt="" />}
              </div>
              <div class="mt-2 grid grid-cols-3 gap-1 text-center">
                <div><p class="text-[10px] text-[var(--uv-text-subtle)]">NUBES</p><p class="font-mono text-lg font-bold text-[var(--uv-accent)]">{{ weather.cloudiness }}%</p></div>
                <div><p class="text-[10px] text-[var(--uv-text-subtle)]">TEMP</p><p class="font-mono text-lg font-bold text-amber-500 dark:text-amber-400">{{ weather.temperature | number:'1.1-1' }}°</p></div>
                <div><p class="text-[10px] text-[var(--uv-text-subtle)]">VIENTO</p><p class="font-mono text-lg font-bold text-[var(--uv-online)]">{{ weather.windSpeed | number:'1.1-1' }}</p></div>
              </div>
              <span class="absolute right-3 top-3 text-[10px] text-[var(--uv-text-subtle)]">ℹ</span>
            </button>
          }

          <!-- UV RAW -->
          <button
            type="button"
            (click)="openModal(SENSOR_INFO['uv_raw'])"
            class="rounded border border-[var(--uv-border-subtle)] bg-[var(--uv-surface-elevated)] p-3 text-left transition-colors hover:border-[var(--uv-accent)] active:scale-[0.98]"
          >
            <div class="flex items-center justify-between">
              <span class="font-mono text-xs tracking-widest text-[var(--uv-text-subtle)]">UV RAW</span>
              <span class="text-xs text-[var(--uv-text-subtle)]">ADC</span>
            </div>
            @if (sensor(reading,'uv_raw')?.status === 'ok') {
              <p class="mt-2 font-mono text-3xl font-bold text-orange-500 dark:text-orange-400">{{ formatValue(sensor(reading,'uv_raw')?.value) }}</p>
            } @else {
              <p class="mt-2 font-mono text-xl font-bold text-[var(--uv-text-subtle)]">-- Desconectado</p>
            }
            <p class="mt-1 text-[10px] text-[var(--uv-text-subtle)]">ML8511 señal cruda</p>
            <span class="absolute right-3 top-3 text-[10px] text-[var(--uv-text-subtle)]">ℹ</span>
          </button>

          <!-- UV VLT -->
          <button
            type="button"
            (click)="openModal(SENSOR_INFO['uv_voltage'])"
            class="rounded border border-[var(--uv-border-subtle)] bg-[var(--uv-surface-elevated)] p-3 text-left transition-colors hover:border-[var(--uv-accent)] active:scale-[0.98]"
          >
            <div class="flex items-center justify-between">
              <span class="font-mono text-xs tracking-widest text-[var(--uv-text-subtle)]">UV VLT</span>
              <span class="text-xs text-[var(--uv-text-subtle)]">V</span>
            </div>
            @if (sensor(reading,'uv_voltage')?.status === 'ok') {
              <p class="mt-2 font-mono text-3xl font-bold text-orange-500 dark:text-orange-400">{{ formatValue(sensor(reading,'uv_voltage')?.value) }}</p>
            } @else {
              <p class="mt-2 font-mono text-xl font-bold text-[var(--uv-text-subtle)]">-- Desconectado</p>
            }
            <p class="mt-1 text-[10px] text-[var(--uv-text-subtle)]">Voltaje sensor ML8511</p>
            <span class="absolute right-3 top-3 text-[10px] text-[var(--uv-text-subtle)]">ℹ</span>
          </button>
        </div>

        <!-- Historial integrado -->
        <article class="rounded border border-[var(--uv-border-subtle)] bg-[var(--uv-surface)] p-4">
          <p class="font-mono text-xs tracking-widest text-[var(--uv-text-subtle)]">HISTORIAL · ÚLTIMAS 12 HORAS</p>

          <div class="relative mt-4 border-l-2 border-[var(--uv-border)] pl-6">
            @for (hour of timeline; track hour.hourLabel) {
              <div class="relative mb-5">
                <span class="absolute -left-[31px] top-1 flex h-5 w-5 items-center justify-center rounded-full bg-[var(--uv-accent)] text-[10px] font-bold text-[var(--uv-bg)]">
                  {{ hour.readings.length }}
                </span>

                <div class="rounded-xl border border-[var(--uv-border)] bg-[var(--uv-surface-elevated)] p-3">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <h3 class="text-sm font-bold text-[var(--uv-text)]">{{ hour.hourLabel }}</h3>
                    <span class="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider" [class]="uvBadgeClass(hour.maxUv)">
                      UV máx {{ hour.maxUv.toFixed(1) }}
                    </span>
                  </div>

                  <div class="mt-2 grid grid-cols-3 gap-2 text-center">
                    <div class="rounded bg-[var(--uv-surface-muted)] p-2">
                      <p class="text-[10px] uppercase text-[var(--uv-text-muted)]">UV promedio</p>
                      <p class="text-base font-bold text-amber-500 dark:text-amber-400">{{ hour.avgUv.toFixed(1) }}</p>
                    </div>
                    <div class="rounded bg-[var(--uv-surface-muted)] p-2">
                      <p class="text-[10px] uppercase text-[var(--uv-text-muted)]">Temp</p>
                      <p class="text-base font-bold text-cyan-600 dark:text-cyan-400">{{ hour.avgTemp.toFixed(1) }}°</p>
                    </div>
                    <div class="rounded bg-[var(--uv-surface-muted)] p-2">
                      <p class="text-[10px] uppercase text-[var(--uv-text-muted)]">Humedad</p>
                      <p class="text-base font-bold text-cyan-600 dark:text-cyan-400">{{ hour.avgHumidity.toFixed(0) }}%</p>
                    </div>
                  </div>

                  @if (hour.readings.length > 0) {
                    <div class="mt-2 text-xs text-[var(--uv-text-muted)]">
                      {{ hour.readings[0].timestamp | date:'HH:mm' }} - {{ hour.readings[hour.readings.length - 1].timestamp | date:'HH:mm' }}
                    </div>
                  }
                </div>
              </div>
            } @empty {
              <div class="rounded-xl border border-[var(--uv-border)] bg-[var(--uv-surface-elevated)] p-6 text-center text-[var(--uv-text)]">
                <p class="text-sm font-bold text-[var(--uv-accent)]">Sin datos históricos</p>
                <p class="mt-1 text-xs text-[var(--uv-text-muted)]">No hay lecturas en las últimas 12 horas.</p>
              </div>
            }
          </div>
        </article>
      </section>
    } @else {
      <section class="flex min-h-[60vh] flex-col items-center justify-center px-4 text-center text-[var(--uv-text-subtle)]">
        <div class="rounded border border-[var(--uv-border-subtle)] bg-[var(--uv-surface)] p-8">
          <p class="animate-pulse font-mono text-xl text-[var(--uv-accent)]">SIN SEÑAL</p>
          <p class="mt-2 text-sm">Esperando telemetría de la estación...</p>
        </div>
      </section>
    }
        <!-- Info Modal -->
        @if (modalInfo(); as modal) {
          <div
            class="fixed inset-0 z-[100] flex items-center justify-center p-4 backdrop-blur-sm"
            style="background: var(--uv-overlay)"
            (click)="closeModal()"
          >
            <article
              class="w-full max-w-md overflow-hidden rounded-3xl border border-[var(--uv-border)] bg-[var(--uv-surface-elevated)] shadow-2xl"
              (click)="$event.stopPropagation()"
            >
              <!-- Header con icono grande -->
              <div class="relative flex flex-col items-center justify-center bg-[var(--uv-surface)] p-6 text-center">
                <button
                  (click)="closeModal()"
                  class="absolute right-4 top-4 text-2xl text-[var(--uv-text-muted)] transition-colors hover:text-[var(--uv-text)]"
                >
                  ×
                </button>
                <div class="text-6xl">{{ modalIcon(modal.title) }}</div>
                <h2 class="mt-3 text-xl font-bold text-[var(--uv-text)]">{{ modal.title.split(' ')[0] }}</h2>
              </div>

              <div class="space-y-4 p-5">
                <!-- ¿Qué significa? -->
                <div class="rounded-2xl bg-[var(--uv-surface)] p-4">
                  <p class="text-xs font-bold uppercase tracking-wider text-[var(--uv-accent)]">¿Qué significa?</p>
                  <p class="mt-2 text-sm leading-relaxed text-[var(--uv-text)]">{{ modal.meaning }}</p>
                </div>

                <!-- ¿Está bien? -->
                @if (modal.normalRange) {
                  <div class="rounded-2xl bg-[var(--uv-surface)] p-4">
                    <p class="text-xs font-bold uppercase tracking-wider text-[var(--uv-online)]">¿Está bien?</p>
                    <p class="mt-2 text-sm leading-relaxed text-[var(--uv-text)]">{{ modal.normalRange }}</p>
                  </div>
                }

                <!-- Cuidado -->
                @if (modal.alert) {
                  <div class="rounded-2xl border border-orange-500/30 bg-orange-500/10 p-4">
                    <p class="text-xs font-bold uppercase tracking-wider text-orange-600 dark:text-orange-400">⚠️ Cuidado</p>
                    <p class="mt-2 text-sm leading-relaxed text-[var(--uv-text)]">{{ modal.alert }}</p>
                  </div>
                }

                <!-- Fuente -->
                @if (modal.source) {
                  <p class="text-center text-xs text-[var(--uv-text-muted)]">
                    Fuente: {{ modal.source }}
                  </p>
                }
              </div>

              <div class="p-4 pt-0">
                <button
                  type="button"
                  (click)="closeModal()"
                  class="w-full rounded-2xl bg-[var(--uv-accent)] py-3 text-sm font-bold uppercase tracking-wider text-[var(--uv-bg)] transition-colors hover:brightness-110"
                >
                  Entendido
                </button>
              </div>
            </article>
          </div>
        }
      `,
})
export class DashboardPageComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly telemetryApi = inject(TelemetryApiService);
  private readonly telemetrySocket = inject(TelemetrySocketService);
  private readonly weatherApi = inject(WeatherApiService);
  private readonly uvAlert = inject(UvAlertService);

  readonly uvRanges = UV_RANGES;
  readonly SENSOR_INFO = SENSOR_INFO;
  modalInfo = signal<MonitorCellInfo | null>(null);

  readonly reading$ = this.route.paramMap.pipe(
    map((params) => params.get('stationId')!),
    switchMap((stationId) =>
      merge(
        this.telemetryApi.latest(stationId).pipe(catchError(() => EMPTY)),
        this.telemetrySocket.stationTelemetry(stationId),
      ),
    ),
    tap((reading) => {
      const uv = reading.sensors.find((s) => s.type === 'uv_index')?.value;
      this.uvAlert.updateUv(typeof uv === 'number' ? uv : null);
    }),
  );

  readonly timeline$ = this.route.paramMap.pipe(
    map((params) => params.get('stationId')!),
    switchMap((stationId) => this.telemetryApi.historyRange(stationId, 12)),
    map((readings) => this.buildTimeline(readings)),
  );

  readonly weather$ = this.route.paramMap.pipe(
    map((params) => params.get('stationId')!),
    switchMap((stationId) =>
      this.weatherApi.get(stationId).pipe(
        startWith(undefined as WeatherData | undefined),
        catchError(() => EMPTY),
      ),
    ),
  );

  openModal(info: MonitorCellInfo) {
    this.modalInfo.set(info);
  }

  modalIcon(title: string): string {
    return ICON_BY_TITLE[title] ?? 'ℹ';
  }

  closeModal() {
    this.modalInfo.set(null);
  }

  sensor(reading: TelemetryReading, type: string): SensorValue | undefined {
    return reading.sensors.find((item) => item.type === type);
  }

  uvSensor(reading: TelemetryReading): SensorValue | undefined {
    return this.sensor(reading, 'uv_index');
  }

  uvInfo(value: number): UvRangeInfo {
    return UV_RANGES.find((range) => value <= range.max) ?? UV_RANGES[UV_RANGES.length - 1];
  }

  uvBar(value: number): number {
    return Math.max(0, Math.min(100, (value / 12) * 100));
  }

  gpsLatitude(reading: TelemetryReading): number | undefined {
    return this.sensor(reading, 'gps_latitude')?.value ?? reading.location?.lat;
  }

  gpsLongitude(reading: TelemetryReading): number | undefined {
    return this.sensor(reading, 'gps_longitude')?.value ?? reading.location?.lng;
  }

  formatValue(value?: number | null): string {
    if (value === undefined || value === null || Number.isNaN(value)) return '--';
    return Number.isInteger(value) ? String(value) : value.toFixed(Math.abs(value) >= 100 ? 1 : 2);
  }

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
