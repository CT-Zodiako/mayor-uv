import { Routes } from '@angular/router';
import { DashboardPageComponent } from './features/dashboard/pages/dashboard-page/dashboard-page.component';
import { HistoryPageComponent } from './features/history/pages/history-page/history-page.component';
import { StationsPageComponent } from './features/stations/pages/stations-page/stations-page.component';
import { AlertsPageComponent } from './features/alerts/pages/alerts-page/alerts-page.component';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'stations' },
  { path: 'stations', component: StationsPageComponent },
  { path: 'stations/:stationId/dashboard', component: DashboardPageComponent },
  { path: 'stations/:stationId/history', component: HistoryPageComponent },
  { path: 'alerts', component: AlertsPageComponent },
];
