import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { PROGRAM } from '../../core/config/program-config';

/** Logo del programa. Monocromo: se pinta con el color de texto, así funciona en claro y oscuro con un solo archivo. */
@Component({
  selector: 'app-logo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-flex h-6 min-w-0 items-center', role: 'img', '[attr.aria-label]': 'logo.nombre' },
  template: `
    @if (logo.monocromo) {
      <span class="block h-full bg-fg [mask-position:left_center] [mask-repeat:no-repeat] [mask-size:contain]" [style.aspect-ratio]="ratio" [style.mask-image]="mask()"></span>
    } @else {
      <img [src]="logo.src" alt="" [width]="logo.ancho" [height]="logo.alto" class="h-full w-auto" [class.dark:hidden]="!!logo.srcOscuro" />
      @if (logo.srcOscuro) { <img [src]="logo.srcOscuro" alt="" [width]="logo.ancho" [height]="logo.alto" class="hidden h-full w-auto dark:block" /> }
    }`,
})
export class LogoComponent {
  private readonly program = inject(PROGRAM);
  readonly logo = { ...this.program.logo, nombre: this.program.cliente };
  readonly ratio = `${this.logo.ancho} / ${this.logo.alto}`;
  readonly mask = computed(() => `url("${new URL(this.logo.src, document.baseURI).href}")`);
}
