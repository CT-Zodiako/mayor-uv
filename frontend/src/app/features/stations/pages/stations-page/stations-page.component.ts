import { Component, inject } from '@angular/core';
import { AsyncPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { StationsApiService } from '../../../../data-access/api/stations-api.service';

@Component({
  selector: 'app-stations-page',
  imports: [AsyncPipe, RouterLink, MatCardModule, MatButtonModule],
  template: `
    <section class="space-y-4">
      <div>
        <h1 class="text-2xl font-semibold">Stations</h1>
        <p class="text-slate-600">Registered ESP32 UV stations.</p>
      </div>

      @for (station of stations$ | async; track station.id) {
        <mat-card>
          <mat-card-header>
            <mat-card-title>{{ station.name }}</mat-card-title>
            <mat-card-subtitle>{{ station.id }} · {{ station.sensorProfile }}</mat-card-subtitle>
          </mat-card-header>
          <mat-card-actions>
            <a mat-button [routerLink]="['/stations', station.id, 'dashboard']">Dashboard</a>
            <a mat-button [routerLink]="['/stations', station.id, 'history']">History</a>
          </mat-card-actions>
        </mat-card>
      } @empty {
        <mat-card>
          <mat-card-content>No stations yet. Create one through the backend API.</mat-card-content>
        </mat-card>
      }
    </section>
  `,
})
export class StationsPageComponent {
  private readonly stationsApi = inject(StationsApiService);
  readonly stations$ = this.stationsApi.list();
}
