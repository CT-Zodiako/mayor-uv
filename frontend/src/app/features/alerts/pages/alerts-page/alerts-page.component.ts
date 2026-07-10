import { Component } from '@angular/core';
import { MatCardModule } from '@angular/material/card';

@Component({
  selector: 'app-alerts-page',
  imports: [MatCardModule],
  template: `
    <section class="space-y-4">
      <h1 class="text-2xl font-semibold">Alerts</h1>
      <mat-card class="rounded-xl border border-[var(--uv-border)] bg-[var(--uv-surface)]">
        <mat-card-content>UV risk and station-health alerts will appear here.</mat-card-content>
      </mat-card>
    </section>
  `,
})
export class AlertsPageComponent {}
