import { Component, Input } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { SensorValue } from '../../../data-access/models/telemetry.model';

@Component({
  selector: 'app-sensor-card',
  imports: [MatCardModule],
  template: `
    <mat-card class="h-full overflow-hidden rounded-2xl border border-[var(--uv-border)] bg-[var(--uv-surface-elevated)] text-[var(--uv-text)] shadow-xl shadow-[var(--uv-shadow)]">
      <mat-card-content>
        <div class="flex items-start justify-between gap-3">
          <div>
            <p class="text-[11px] font-bold uppercase tracking-[0.25em] text-[var(--uv-accent)]">{{ sensor?.type }}</p>
            <h3 class="mt-1 font-semibold" [class.text-lg]="variant !== 'compact'" [class.text-base]="variant === 'compact'">
              {{ sensor?.label || sensor?.type }}
            </h3>
          </div>
          <span
            class="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[var(--uv-accent)]/30 bg-[var(--uv-accent)]/10 text-xs font-bold text-[var(--uv-accent)]"
            [attr.title]="description"
            aria-label="Measurement information"
          >
            i
          </span>
        </div>

        <div class="mt-4 font-black tracking-tight" [class.text-3xl]="variant !== 'compact'" [class.text-2xl]="variant === 'compact'">
          {{ formatValue(sensor?.value) }} <span class="text-sm font-semibold text-[var(--uv-text-muted)]">{{ sensor?.unit }}</span>
        </div>

        <p class="mt-3 text-sm leading-5 text-[var(--uv-text-muted)]" [class.line-clamp-2]="variant === 'compact'">{{ description }}</p>
      </mat-card-content>
    </mat-card>
  `,
})
export class SensorCardComponent {
  @Input({ required: true }) sensor!: SensorValue;
  @Input() variant: 'default' | 'compact' = 'default';

  get description(): string {
    return SENSOR_DESCRIPTIONS[this.sensor?.type ?? ''] ?? 'Muestra una medición enviada por la estación.';
  }

  formatValue(value?: number | null): string {
    if (value === undefined || value === null || Number.isNaN(value)) {
      return '--';
    }
    return Number.isInteger(value) ? String(value) : value.toFixed(Math.abs(value) >= 100 ? 1 : 2);
  }
}

const SENSOR_DESCRIPTIONS: Record<string, string> = {
  temperature: 'Temperatura del aire medida por el DHT.',
  humidity: 'Cantidad de humedad en el aire medida por el DHT.',
  temperature_bme280: 'Temperatura del aire medida por el BME280.',
  humidity_bme280: 'Humedad del aire medida por el BME280.',
  pressure: 'Presión atmosférica; ayuda a observar cambios del clima.',
  altitude_estimated: 'Altura estimada usando la presión del aire.',
  uv_raw: 'Valor crudo del sensor UV antes de convertirlo.',
  uv_voltage: 'Voltaje que entrega el sensor UV ML8511.',
  uv_index: 'Nivel estimado de radiación UV. Más alto significa más riesgo solar.',
  ambient_light_raw: 'Cantidad de luz ambiente leída por el TEMT6000.',
  ambient_light_voltage: 'Voltaje que entrega el sensor de luz TEMT6000.',
  gps_satellites: 'Cantidad de satélites GPS detectados.',
  gps_hdop: 'Precisión aproximada del GPS. Más bajo suele ser mejor.',
  gps_latitude: 'Latitud actual calculada por el GPS.',
  gps_longitude: 'Longitud actual calculada por el GPS.',
  gps_speed: 'Velocidad estimada por el GPS.',
};
