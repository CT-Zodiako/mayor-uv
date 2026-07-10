import { Component, EventEmitter, Input, Output } from '@angular/core';

const SPARKLINE_PATHS: Record<string, string> = {
  temp: 'M0 22 Q 8 18, 16 20 T 32 14 T 48 19 T 64 12 T 80 16 T 96 13',
  humidity: 'M0 18 Q 12 24, 24 16 T 48 22 T 72 14 T 96 18',
  uv: 'M0 20 Q 10 20, 20 18 T 40 15 T 60 16 T 80 10 T 96 12',
  light: 'M0 24 Q 15 10, 30 18 T 60 12 T 96 16',
  pressure: 'M0 20 Q 10 20, 20 18 T 40 15 T 60 16 T 80 10 T 96 12',
};

export interface MonitorCellInfo {
  title: string;
  meaning: string;
  normalRange?: string;
  alert?: string;
  source?: string;
}

@Component({
  selector: 'app-monitor-cell',
  imports: [],
  template: `
    <button
      type="button"
      (click)="open.emit(info)"
      class="relative w-full overflow-hidden rounded border border-[var(--uv-border-subtle)] bg-[var(--uv-surface-elevated)] p-3 text-left transition-colors hover:border-[var(--uv-accent)] hover:shadow-[0_0_12px_rgba(var(--uv-accent-rgb),0.15)] active:scale-[0.98]"
    >
      <div class="flex items-center justify-between">
        <span class="font-mono text-xs tracking-widest text-[var(--uv-text-subtle)]">{{ title }}</span>
        <span class="text-sm">{{ icon }}</span>
      </div>
      <div class="mt-2 flex flex-col">
        <div class="flex items-baseline gap-1.5">
          <span class="text-4xl font-black tracking-tighter md:text-5xl" [style.color]="effectiveColor">{{ displayValue }}</span>
          @if (!isDisconnected) {
            <span class="font-mono text-sm" [style.color]="effectiveColor">{{ unit }}</span>
          }
        </div>
        @if (isDisconnected) {
          <span class="text-[10px] font-bold uppercase tracking-wider text-[var(--uv-text-subtle)]">Desconectado</span>
        }
      </div>
      <svg class="absolute bottom-2 right-2 h-10 w-24 opacity-20" viewBox="0 0 100 30" preserveAspectRatio="none">
        <path [attr.d]="sparklinePath" fill="none" [attr.stroke]="effectiveColor" stroke-width="2" />
      </svg>
      <p class="mt-3 text-[10px] text-[var(--uv-text-subtle)]">{{ description }}</p>
      <span class="absolute right-2 top-2 text-[10px] text-[var(--uv-text-subtle)]">ℹ</span>
    </button>
  `,
})
export class MonitorCellComponent {
  @Input({ required: true }) title!: string;
  @Input({ required: true }) unit!: string;
  @Input() value?: number | null;
  @Input() status?: 'ok' | 'disconnected' | 'error' = 'ok';
  @Input() icon = '●';
  @Input() color = '#00f0ff';
  @Input() sparkline: keyof typeof SPARKLINE_PATHS = 'temp';
  @Input() description = '';
  @Input({ required: true }) info!: MonitorCellInfo;
  @Output() open = new EventEmitter<MonitorCellInfo>();

  get isDisconnected(): boolean {
    return this.status !== 'ok' || this.value === undefined || this.value === null || Number.isNaN(this.value);
  }

  get displayValue(): string {
    if (this.isDisconnected) return '--';
    return Number.isInteger(this.value) ? String(this.value) : this.value!.toFixed(1);
  }

  get effectiveColor(): string {
    return this.isDisconnected ? 'var(--uv-text-subtle)' : this.color;
  }

  get sparklinePath(): string {
    return SPARKLINE_PATHS[this.sparkline] ?? SPARKLINE_PATHS['temp'];
  }
}
