import { Component, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { ThemeService } from '../../core/services/theme.service';
import { UvAlertService } from '../../core/services/uv-alert.service';

@Component({
  selector: 'app-shell',
  imports: [RouterLink, RouterLinkActive],
  template: `
    <div
      class="flex min-h-screen flex-col bg-[var(--uv-bg)] text-[var(--uv-text)] transition-all duration-300"
      [style.border-color]="uvAlert.alert()?.color ?? 'transparent'"
      style="border-width: 0 0 0 4px;"
    >
      <!-- UV Alert banner -->
      @if (uvAlert.alert(); as alert) {
        <div
          class="fixed top-0 z-[60] flex h-10 w-full items-center justify-center gap-2 px-4 text-xs font-bold uppercase tracking-wider text-[var(--uv-bg)] shadow-md transition-colors duration-300"
          [style.background]="alert.color"
        >
          <span class="rounded bg-[var(--uv-bg)] px-1.5 py-0.5 text-[10px]" [style.color]="alert.color">UV {{ alert.label }}</span>
          <span class="truncate">{{ alert.message }}</span>
        </div>
      }

      <header
        class="fixed top-0 z-50 flex h-16 w-full items-center justify-between border-b border-[var(--uv-border)] bg-[var(--uv-bg)] px-4 transition-all duration-300"
        [class.!top-10]="uvAlert.alert()"
      >
        <div class="flex items-center gap-2">
          <span class="text-2xl text-[var(--uv-text-muted)]">☰</span>
          <h1 class="text-xl font-bold tracking-tight text-[var(--uv-text-muted)]">UV MAYOR</h1>
        </div>
        <div class="flex items-center gap-3">
          <button
            type="button"
            (click)="themeService.toggle()"
            [attr.aria-label]="themeService.theme() === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'"
            class="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--uv-border)] bg-[var(--uv-surface-elevated)] text-[var(--uv-text-muted)] transition-colors hover:border-[var(--uv-accent)] hover:text-[var(--uv-accent)]"
          >
            @if (themeService.theme() === 'dark') {
              <span class="text-lg">☀</span>
            } @else {
              <span class="text-lg">☾</span>
            }
          </button>
          <a routerLink="/stations" class="text-2xl text-[var(--uv-text-muted)]">◎</a>
        </div>
      </header>

      <main
        class="flex-1 px-4 pb-24 transition-all duration-300"
        [class.!pt-28]="uvAlert.alert()"
        [class.!pt-20]="!uvAlert.alert()"
      >
        <ng-content />
      </main>

      <nav class="fixed bottom-0 z-50 flex h-20 w-full items-center justify-around border-t border-[var(--uv-border)] bg-[var(--uv-surface-elevated)] px-2">
        <a
          routerLink="/stations"
          routerLinkActive="text-[var(--uv-accent)]"
          class="flex flex-col items-center gap-1 p-2 text-[var(--uv-text-muted)]"
        >
          <span class="text-lg">◎</span>
          <span class="text-[10px] font-semibold uppercase tracking-wider">Ver Estaciones</span>
        </a>
      </nav>
    </div>
  `,
})
export class ShellComponent {
  private readonly router = inject(Router);
  readonly themeService = inject(ThemeService);
  readonly uvAlert = inject(UvAlertService);

  stationId(): string {
    const urlSegments = this.router.url.split('/');
    const stationIndex = urlSegments.indexOf('stations');
    return stationIndex >= 0 && urlSegments[stationIndex + 1] ? urlSegments[stationIndex + 1] : '01';
  }
}
