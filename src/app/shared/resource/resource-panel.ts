import { Injectable } from '@angular/core';
import { Subject } from 'rxjs';

/**
 * Lo provee el listado. Un formulario que lo encuentra se dibuja en el panel lateral, sobre el listado;
 * uno que no (`form.page`), ocupa su propia página.
 */
@Injectable()
export class ResourcePanel {
  /** Registro guardado: el listado se actualiza sin perder búsqueda, filtros ni posición. */
  /** A dónde vuelve al cerrarse, si no es el listado del módulo. */
  home: () => string | null = () => null;
  readonly saved = new Subject<{ id: number; created: boolean }>();
}
