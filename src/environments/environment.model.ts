import type { Type } from '@angular/core';
import type { ProgramConfig } from '../app/core/config/program-config';

/** Lo que solo existe en la demo. En producción es null y nada de src/app/mocks entra en la compilación. */
export interface DemoKit {
  start(program: ProgramConfig): Promise<void>;
  /** Ayudas en la pantalla de ingreso: roles de prueba y el código que habría llegado por correo. Recibe `correo`, `envio` y `done`. */
  login(): Promise<Type<unknown>>;
  /** Reemplaza a la página de Microsoft. Recibe `done`. */
  microsoft(): Promise<Type<unknown>>;
}
export interface Environment { production: boolean; demo: DemoKit | null }
