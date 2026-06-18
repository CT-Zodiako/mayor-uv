import { Component, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';

@Component({
  selector: 'app-shell',
  imports: [RouterLink, RouterLinkActive],
  template: `
    <div class="flex min-h-screen flex-col bg-[#051424] text-[#d4e4fa]">
      <header class="fixed top-0 z-50 flex h-16 w-full items-center justify-between border-b border-[#45464d] bg-[#051424] px-4">
        <div class="flex items-center gap-2">
          <span class="text-2xl text-[#bec6e0]">☰</span>
          <h1 class="text-xl font-bold tracking-tight text-[#bec6e0]">UV MAYOR</h1>
        </div>
        <a routerLink="/stations" class="text-2xl text-[#bec6e0]">◎</a>
      </header>

      <main class="flex-1 px-4 pb-24 pt-20">
        <ng-content />
      </main>

      <nav class="fixed bottom-0 z-50 flex h-20 w-full items-center justify-around border-t border-[#45464d] bg-[#1c2b3c] px-2">
        <a
          [routerLink]="['/stations', stationId(), 'dashboard']"
          routerLinkActive="text-[#5de6ff]"
          class="flex flex-col items-center gap-1 p-2 text-[#c6c6cd]"
        >
          <span class="text-lg">◎</span>
          <span class="text-[10px] font-semibold uppercase tracking-wider">Lecturas Online</span>
        </a>

        <a
          [routerLink]="['/stations', stationId(), 'history']"
          routerLinkActive="text-[#5de6ff]"
          class="flex flex-col items-center gap-1 p-2 text-[#c6c6cd]"
        >
          <span class="text-lg">📈</span>
          <span class="text-[10px] font-semibold uppercase tracking-wider">Historial</span>
        </a>

        <a
          routerLink="/alerts"
          routerLinkActive="text-[#5de6ff]"
          class="flex flex-col items-center gap-1 p-2 text-[#c6c6cd]"
        >
          <span class="text-lg">🔔</span>
          <span class="text-[10px] font-semibold uppercase tracking-wider">Alertas</span>
        </a>
      </nav>
    </div>
  `,
})
export class ShellComponent {
  private readonly router = inject(Router);

  stationId(): string {
    const urlSegments = this.router.url.split('/');
    const stationIndex = urlSegments.indexOf('stations');
    return stationIndex >= 0 && urlSegments[stationIndex + 1] ? urlSegments[stationIndex + 1] : '01';
  }
}
