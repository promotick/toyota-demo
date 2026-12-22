import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { PROGRAM } from '../core/config/program-config';

/** Registro encontrado. `modulo` dice en qué pantalla se abre su ficha. */
export interface SearchHit { modulo: string; id: number; titulo: string; detalle: string; estado?: boolean }

export const MIN_SEARCH = 2;

/** Búsqueda global de registros. El texto va en el cuerpo y no en la URL: puede ser un documento o un correo, y las URLs quedan en los logs. */
@Injectable({ providedIn: 'root' })
export class SearchService {
  private readonly http = inject(HttpClient);
  private readonly base = inject(PROGRAM).api.base;
  find(texto: string) { return firstValueFrom(this.http.post<SearchHit[]>(`${this.base}/buscar`, { texto })); }
}
