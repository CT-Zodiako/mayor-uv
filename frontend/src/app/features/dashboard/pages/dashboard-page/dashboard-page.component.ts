import { AsyncPipe, DatePipe, DecimalPipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { catchError, EMPTY, map, merge, startWith, switchMap } from 'rxjs';
import { SensorValue, TelemetryReading } from '../../../../data-access/models/telemetry.model';
import { WeatherData } from '../../../../data-access/models/weather.model';
import { TelemetryApiService } from '../../../../data-access/api/telemetry-api.service';
import { WeatherApiService } from '../../../../data-access/api/weather-api.service';
import { TelemetrySocketService } from '../../../../data-access/realtime/telemetry-socket.service';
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

const UV_RANGES: UvRangeInfo[] = [
  { max: 2, label: 'BAJO', color: '#00ff88', bg: 'rgba(0,255,136,0.12)', text: '#00ff88', description: 'Riesgo mínimo.', protection: 'Sin protección especial.' },
  { max: 5, label: 'MODERADO', color: '#ffcc00', bg: 'rgba(255,204,0,0.12)', text: '#ffcc00', description: 'Riesgo moderado.', protection: 'SPF 30+, sombrero y lentes.' },
  { max: 7, label: 'ALTO', color: '#ff9500', bg: 'rgba(255,149,0,0.12)', text: '#ff9500', description: 'Daño en 15-25 min.', protection: 'Evitar sol 10am-4pm. SPF 30+.' },
  { max: 10, label: 'MUY ALTO', color: '#ff3366', bg: 'rgba(255,51,102,0.12)', text: '#ff3366', description: 'Daño en 10-15 min.', protection: 'Protección total. SPF 50+.' },
  { max: 999, label: 'EXTREMO', color: '#cc66ff', bg: 'rgba(204,102,255,0.12)', text: '#cc66ff', description: 'Daño en <10 min.', protection: 'Evitar exposición.' },
];

const SENSOR_INFO: Record<string, MonitorCellInfo> = {
  temperature: {
    title: 'Temperatura (TEMP)',
    meaning: 'Indica la temperatura del aire ambiente medida por el sensor DHT22.',
    normalRange: 'Confort térmico general entre 18 °C y 26 °C.',
    alert: 'Valores mayores a 35 °C pueden indicar golpe de calor si hay exposición prolongada.',
    source: 'Sensor DHT22',
  },
  humidity: {
    title: 'Humedad relativa (HUM)',
    meaning: 'Cantidad de vapor de agua presente en el aire respecto al máximo posible a esa temperatura.',
    normalRange: 'Confort entre 40 % y 60 %.',
    alert: 'Por debajo de 30 % puede resecar piel y vías respiratorias. Por encima de 70 % aumenta la sensación térmica.',
    source: 'Sensor DHT22',
  },
  light: {
    title: 'Luz ambiente (LIGHT)',
    meaning: 'Intensidad de luz visible detectada por el sensor TEMT6000.',
    normalRange: 'Interiores: 50-500 adc. Exterior nublado: 1000-3000 adc. Sol directo: >3000 adc.',
    alert: 'Valores bajos con alto UV indican que la estación podría estar a la sombra.',
    source: 'Sensor TEMT6000',
  },
  pressure: {
    title: 'Presión atmosférica (PRES)',
    meaning: 'Peso del aire sobre la superficie terrestre. Ayuda a predecir cambios de clima.',
    normalRange: 'Al nivel del mar: aproximadamente 1013 hPa.',
    alert: 'Caídas rápidas pueden indicar tormentas próximas.',
    source: 'Sensor BME280',
  },
  uv_raw: {
    title: 'UV RAW',
    meaning: 'Valor crudo del conversor analógico-digital (ADC) del sensor ML8511 antes de convertirse a índice UV.',
    normalRange: 'Depende de la calibración del sensor y la ganancia del circuito.',
    alert: 'Se usa internamente para calcular el índice UV. No es una medida directa de riesgo.',
    source: 'Sensor ML8511',
  },
  uv_voltage: {
    title: 'UV Voltage (UV VLT)',
    meaning: 'Voltaje de salida del sensor ML8511. Se usa junto con la curva de calibración para estimar el índice UV.',
    normalRange: 'Típico entre 0.8 V y 2.5 V bajo luz UV.',
    alert: 'Mayor voltaje generalmente indica mayor radiación UV.',
    source: 'Sensor ML8511',
  },
  uv_index: {
    title: 'Índice UV',
    meaning: 'Escala internacional desarrollada por la OMS para medir la intensidad de la radiación ultravioleta y el riesgo de daño a la piel y ojos.',
    normalRange: '0-2 bajo, 3-5 moderado, 6-7 alto, 8-10 muy alto, 11+ extremo.',
    alert: 'A partir de 3 se recomienda protección solar. A partir de 8 se considera riesgo elevado.',
    source: 'Calculado desde ML8511 según OMS',
  },
  gps: {
    title: 'GPS',
    meaning: 'Posición geográfica de la estación obtenida del módulo GPS NEO-6M.',
    normalRange: 'Latitud y longitud válidas cuando hay suficientes satélites visibles.',
    alert: 'Pocos satélites o HDOP alto indican menor precisión.',
    source: 'Módulo GPS NEO-6M',
  },
  weather: {
    title: 'Clima local',
    meaning: 'Información meteorológica actual de OpenWeather basada en las coordenadas GPS de la estación.',
    normalRange: 'Actualización periódica según condiciones locales.',
    alert: 'Datos externos de referencia, no mediciones locales.',
    source: 'OpenWeather API',
  },
};

@Component({
  selector: 'app-dashboard-page',
  imports: [AsyncPipe, DatePipe, DecimalPipe, MonitorCellComponent],
  template: `
    @if (reading$ | async; as reading) {
      @let uv = uvSensor(reading);
      @let uvValue = uv?.value ?? 0;
      @let info = uvInfo(uvValue);

      <section class="mx-auto max-w-7xl space-y-3 px-3 pb-24 pt-3 md:pt-4">
        <!-- Header monitor -->
        <div class="flex items-center justify-between rounded border border-[#2a2a2a] bg-[#0a0a0a] px-3 py-2 font-mono text-xs tracking-wider text-[#888]">
          <div class="flex items-center gap-3">
            <span class="text-[#00f0ff]">UV STATION MONITOR</span>
            <span class="rounded bg-[#00ff88]/10 px-2 py-0.5 text-[#00ff88]">● ONLINE</span>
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
            <span class="text-7xl font-black tracking-tighter text-white md:text-8xl">{{ formatValue(uvValue) }}</span>
            <span class="text-2xl font-mono" [style.color]="info.text">UV</span>
          </div>
          <div class="mt-3 h-2 w-full overflow-hidden rounded bg-black/40">
            <div class="h-full rounded bg-gradient-to-r from-[#00ff88] via-[#ffcc00] via-[#ff9500] via-[#ff3366] to-[#cc66ff]" [style.width.%]="uvBar(uvValue)"></div>
          </div>
          <div class="mt-3 font-mono text-xs leading-relaxed" [style.color]="info.text">
            {{ info.protection }}
          </div>
          <span class="absolute right-3 top-3 text-[10px] text-[#666]">ℹ</span>
        </article>

        <!-- UV Scale / OMS reference below UV INDEX -->
        <article class="rounded border border-[#2a2a2a] bg-[#0a0a0a] p-4">
          <p class="font-mono text-xs tracking-widest text-[#888]">ESCALA UV / OMS</p>
          <div class="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
            @for (range of uvRanges; track range.label) {
              <div class="rounded bg-[#151515] p-2">
                <div class="flex items-center gap-2">
                  <span class="h-2.5 w-2.5 rounded-full" [style.background]="range.color"></span>
                  <span class="font-mono text-xs font-bold" [style.color]="range.text">{{ range.label }}</span>
                  <span class="ml-auto font-mono text-[10px] text-[#666]">≤{{ range.max > 10 ? '11+' : range.max }}</span>
                </div>
                <p class="mt-1 text-[10px] leading-relaxed text-[#aaa]">{{ range.protection }}</p>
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
            icon="🌡"
            color="#00f0ff"
            sparkline="temp"
            description="DHT22"
            [info]="SENSOR_INFO['temperature']"
            (open)="openModal($event)"
          />

          <app-monitor-cell
            title="HUM"
            unit="%"
            [value]="sensor(reading,'humidity')?.value"
            icon="💧"
            color="#00f0ff"
            sparkline="humidity"
            description="DHT22"
            [info]="SENSOR_INFO['humidity']"
            (open)="openModal($event)"
          />

          <app-monitor-cell
            title="LIGHT"
            unit="adc"
            [value]="sensor(reading,'ambient_light_raw')?.value"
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
            class="col-span-2 rounded border border-[#2a2a2a] bg-[#0f0f0f] p-3 text-left transition-colors hover:border-[#5de6ff] active:scale-[0.98] md:col-span-1"
          >
            <div class="flex items-center justify-between">
              <span class="font-mono text-xs tracking-widest text-[#888]">GPS</span>
              <span class="text-sm">🛰</span>
            </div>
            <div class="mt-2 space-y-1 font-mono text-sm text-[#00f0ff]">
              <div class="flex justify-between"><span class="text-[#666]">LAT</span><span>{{ formatValue(gpsLatitude(reading)) }}</span></div>
              <div class="flex justify-between"><span class="text-[#666]">LON</span><span>{{ formatValue(gpsLongitude(reading)) }}</span></div>
              <div class="flex justify-between"><span class="text-[#666]">SAT</span><span>{{ formatValue(sensor(reading,'gps_satellites')?.value) }}</span></div>
            </div>
            <span class="absolute right-3 top-3 text-[10px] text-[#555]">ℹ</span>
          </button>

          <!-- Weather -->
          @if (weather$ | async; as weather) {
            <button
              type="button"
              (click)="openModal(SENSOR_INFO['weather'])"
              class="col-span-2 rounded border border-[#2a2a2a] bg-[#0f0f0f] p-3 text-left transition-colors hover:border-[#5de6ff] active:scale-[0.98] md:col-span-1"
            >
              <div class="flex items-start justify-between">
                <span class="font-mono text-xs tracking-widest text-[#888]">CLIMA · {{ weather.city }}</span>
                @if (weather.iconUrl) {<img [src]="weather.iconUrl" class="h-8 w-8" alt="" />}
              </div>
              <div class="mt-2 grid grid-cols-3 gap-1 text-center">
                <div><p class="text-[10px] text-[#666]">NUBES</p><p class="font-mono text-lg font-bold text-[#00f0ff]">{{ weather.cloudiness }}%</p></div>
                <div><p class="text-[10px] text-[#666]">TEMP</p><p class="font-mono text-lg font-bold text-[#ffcc00]">{{ weather.temperature | number:'1.1-1' }}°</p></div>
                <div><p class="text-[10px] text-[#666]">VIENTO</p><p class="font-mono text-lg font-bold text-[#00ff88]">{{ weather.windSpeed | number:'1.1-1' }}</p></div>
              </div>
              <span class="absolute right-3 top-3 text-[10px] text-[#555]">ℹ</span>
            </button>
          }

          <!-- UV RAW -->
          <button
            type="button"
            (click)="openModal(SENSOR_INFO['uv_raw'])"
            class="rounded border border-[#2a2a2a] bg-[#0f0f0f] p-3 text-left transition-colors hover:border-[#5de6ff] active:scale-[0.98]"
          >
            <div class="flex items-center justify-between">
              <span class="font-mono text-xs tracking-widest text-[#888]">UV RAW</span>
              <span class="text-xs text-[#666]">ADC</span>
            </div>
            <p class="mt-2 font-mono text-3xl font-bold text-[#ff9500]">{{ formatValue(sensor(reading,'uv_raw')?.value) }}</p>
            <p class="mt-1 text-[10px] text-[#666]">ML8511 señal cruda</p>
            <span class="absolute right-3 top-3 text-[10px] text-[#555]">ℹ</span>
          </button>

          <!-- UV VLT -->
          <button
            type="button"
            (click)="openModal(SENSOR_INFO['uv_voltage'])"
            class="rounded border border-[#2a2a2a] bg-[#0f0f0f] p-3 text-left transition-colors hover:border-[#5de6ff] active:scale-[0.98]"
          >
            <div class="flex items-center justify-between">
              <span class="font-mono text-xs tracking-widest text-[#888]">UV VLT</span>
              <span class="text-xs text-[#666]">V</span>
            </div>
            <p class="mt-2 font-mono text-3xl font-bold text-[#ff9500]">{{ formatValue(sensor(reading,'uv_voltage')?.value) }}</p>
            <p class="mt-1 text-[10px] text-[#666]">Voltaje sensor ML8511</p>
            <span class="absolute right-3 top-3 text-[10px] text-[#555]">ℹ</span>
          </button>
        </div>
      </section>
    } @else {
      <section class="flex min-h-[60vh] flex-col items-center justify-center px-4 text-center text-[#888]">
        <div class="rounded border border-[#2a2a2a] bg-[#0a0a0a] p-8">
          <p class="animate-pulse font-mono text-xl text-[#00f0ff]">SIN SEÑAL</p>
          <p class="mt-2 text-sm">Esperando telemetría de la estación...</p>
        </div>
      </section>
    }

    <!-- Info Modal -->
    @if (modalInfo(); as modal) {
      <div
        class="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
        (click)="closeModal()"
      >
        <article class="w-full max-w-md rounded-2xl border border-[#45464d] bg-[#0f0f0f] p-5 shadow-2xl" (click)="$event.stopPropagation()">
          <div class="flex items-start justify-between">
            <h2 class="text-lg font-bold text-[#00f0ff]">{{ modal.title }}</h2>
            <button (click)="closeModal()" class="text-2xl text-[#888] hover:text-white">×</button>
          </div>

          <div class="mt-4 space-y-3 text-sm text-[#d4e4fa]">
            <div class="rounded border border-[#2a2a2a] bg-[#0a0a0a] p-3">
              <p class="text-xs uppercase tracking-wider text-[#888]">¿Qué indica?</p>
              <p class="mt-1">{{ modal.meaning }}</p>
            </div>

            @if (modal.normalRange) {
              <div class="rounded border border-[#2a2a2a] bg-[#0a0a0a] p-3">
                <p class="text-xs uppercase tracking-wider text-[#888]">Rango normal</p>
                <p class="mt-1">{{ modal.normalRange }}</p>
              </div>
            }

            @if (modal.alert) {
              <div class="rounded border border-[#ff9500]/30 bg-[#ff9500]/10 p-3">
                <p class="text-xs uppercase tracking-wider text-[#ff9500]">Alerta / Nota</p>
                <p class="mt-1">{{ modal.alert }}</p>
              </div>
            }

            @if (modal.source) {
              <div class="text-xs text-[#666]">
                Fuente: {{ modal.source }}
              </div>
            }
          </div>

          <button
            type="button"
            (click)="closeModal()"
            class="mt-5 w-full rounded bg-[#00f0ff]/10 py-2 text-sm font-bold uppercase tracking-wider text-[#00f0ff] transition-colors hover:bg-[#00f0ff]/20"
          >
            Entendido
          </button>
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

  formatValue(value?: number): string {
    if (value === undefined || value === null || Number.isNaN(value)) return '--';
    return Number.isInteger(value) ? String(value) : value.toFixed(Math.abs(value) >= 100 ? 1 : 2);
  }
}
