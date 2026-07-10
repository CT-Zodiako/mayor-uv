import { Injectable, signal } from '@angular/core';

export type UvLevel = 'low' | 'moderate' | 'high' | 'very_high' | 'extreme' | null;

export interface UvAlertInfo {
  level: UvLevel;
  label: string;
  color: string;
  message: string;
}

@Injectable({ providedIn: 'root' })
export class UvAlertService {
  readonly alert = signal<UvAlertInfo | null>(null);

  updateUv(value: number | null | undefined) {
    if (value === null || value === undefined || Number.isNaN(value)) {
      this.alert.set(null);
      return;
    }

    let info: UvAlertInfo;

    if (value <= 2) {
      info = {
        level: 'low',
        label: 'BAJO',
        color: '#00ff88',
        message: 'Riesgo mínimo. Sin protección especial.',
      };
    } else if (value <= 5) {
      info = {
        level: 'moderate',
        label: 'MODERADO',
        color: '#ffcc00',
        message: 'Riesgo moderado. Usá SPF 30+, sombrero y lentes.',
      };
    } else if (value <= 7) {
      info = {
        level: 'high',
        label: 'ALTO',
        color: '#ff9500',
        message: 'Daño en 15-25 min. Evitá el sol de 10am a 4pm.',
      };
    } else if (value <= 10) {
      info = {
        level: 'very_high',
        label: 'MUY ALTO',
        color: '#ff3366',
        message: 'Daño en 10-15 min. Protección total. SPF 50+.',
      };
    } else {
      info = {
        level: 'extreme',
        label: 'EXTREMO',
        color: '#cc66ff',
        message: 'Daño en menos de 10 min. Evitá la exposición.',
      };
    }

    this.alert.set(info);
  }

  clear() {
    this.alert.set(null);
  }
}
