import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ToasterComponent } from '@zonacards/ui/toast';
import { ConfirmHostComponent } from '@zonacards/ui/unsaved';
import { ThemeService } from './core/theme/theme.service';

/** Avisos y confirmaciones viven en la raíz: siguen a la vista al pasar del formulario al listado o al salir de la sesión. */
@Component({
  selector: 'app-root',
  imports: [RouterOutlet, ToasterComponent, ConfirmHostComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<router-outlet /><zc-toaster />@defer (on idle) { <zc-confirm-host /> }',
})
export class App { constructor() { inject(ThemeService); } }
