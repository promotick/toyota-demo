import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { LogoComponent } from '../../shared/ui/logo.component';

/** Marco de las pantallas sin sesión: logo, título y formulario centrados. */
@Component({
  selector: 'app-auth-layout',
  imports: [LogoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'grid min-h-dvh grid-cols-[minmax(0,1fr)] place-items-center bg-bg px-4 py-10' },
  template: `
    <main class="grid w-full max-w-[420px] grid-cols-[minmax(0,1fr)] gap-6 rounded-lg border border-border bg-surface p-6 shadow-xs sm:p-8">
      <app-logo class="h-8" />
      <div class="grid gap-1"><h1 class="text-heading font-semibold leading-8">{{ title() }}</h1>@if (text()) { <p class="text-body-sm text-muted">{{ text() }}</p> }</div>
      <ng-content />
    </main>`,
})
export class AuthLayoutComponent {
  readonly title = input.required<string>();
  readonly text = input('');
}
