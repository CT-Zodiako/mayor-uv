import { isPlatformBrowser } from '@angular/common';
import { effect, inject, Injectable, PLATFORM_ID, signal } from '@angular/core';

export type AppTheme = 'light' | 'dark';

const STORAGE_KEY = 'uv-mayor-theme';

@Injectable({
  providedIn: 'root',
})
export class ThemeService {
  private readonly platformId = inject(PLATFORM_ID);

  readonly theme = signal<AppTheme>(this.initialTheme());

  constructor() {
    effect(() => {
      const value = this.theme();
      if (isPlatformBrowser(this.platformId)) {
        const root = document.documentElement;
        root.classList.toggle('dark', value === 'dark');
        localStorage.setItem(STORAGE_KEY, value);
      }
    });
  }

  toggle(): void {
    this.theme.update((current) => (current === 'dark' ? 'light' : 'dark'));
  }

  set(value: AppTheme): void {
    this.theme.set(value);
  }

  private initialTheme(): AppTheme {
    if (isPlatformBrowser(this.platformId)) {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored === 'light' || stored === 'dark') {
        return stored;
      }
      if (window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
        return 'dark';
      }
    }
    return 'light';
  }
}
