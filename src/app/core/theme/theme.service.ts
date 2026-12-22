import { DOCUMENT } from '@angular/common';
import { Injectable, effect, inject, signal } from '@angular/core';

export type ThemeMode = 'light' | 'dark' | 'system';
const KEY = 'admin-tema';
const read = (): ThemeMode => { try { const v = localStorage.getItem(KEY); return v === 'light' || v === 'dark' ? v : 'system'; } catch { return 'system'; } };

/** Tema claro, oscuro o del sistema. Se recuerda en el navegador. */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly doc = inject(DOCUMENT);
  private readonly media = this.doc.defaultView?.matchMedia('(prefers-color-scheme: dark)');
  private readonly systemDark = signal(this.media?.matches ?? false);
  readonly mode = signal<ThemeMode>(read());
  constructor() {
    this.media?.addEventListener('change', e => this.systemDark.set(e.matches));
    effect(() => {
      const m = this.mode();
      this.doc.documentElement.classList.toggle('dark', m === 'dark' || (m === 'system' && this.systemDark()));
      try { localStorage.setItem(KEY, m); } catch { /* almacenamiento no disponible */ }
    });
  }
}
