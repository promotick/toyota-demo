import { Location } from '@angular/common';
import { Injectable, InjectionToken, inject } from '@angular/core';
import { Router } from '@angular/router';
import { moduleById, routeOf } from '../../core/access/modules';
import { ResourceDef } from './resource.model';

/** Definición de cualquier módulo, para abrir su ficha sin salir del listado actual. La provee la aplicación. */
export const RESOURCE_LOOKUP = new InjectionToken<(module: string) => Promise<ResourceDef | undefined>>('RESOURCE_LOOKUP');

/** Una ficha abierta: módulo e ID. */
export interface SheetRef { module: string; id: number }
export const sameRef = (a: SheetRef | undefined, b: SheetRef | undefined) => !!a && !!b && a.module === b.module && a.id === b.id;

const MAX = 8;
/** `?ficha=4~usuarios.2` → la ficha 4 del listado y, encima, la del usuario 2. Lo que no es válido se descarta. */
export function parseSheets(v: string | null, own: string): SheetRef[] {
  const refs = (v ?? '').split('~').map(x => /^(?:([a-z-]+)\.)?(\d{1,15})$/.exec(x));
  return refs.every(Boolean) ? refs.slice(0, MAX).map(m => ({ module: m![1] ?? own, id: Number(m![2]) })) : [];
}
export const sheetsText = (refs: readonly SheetRef[], own: string) => refs.map(r => (r.module === own ? '' : r.module + '.') + r.id).join('~') || null;
/** Abre otra ficha encima. Si ya estaba abierta más abajo, vuelve a ella: ir y venir entre dos registros no apila fichas. */
export function pushSheet(refs: readonly SheetRef[], next: SheetRef): SheetRef[] {
  const at = refs.findIndex(r => sameRef(r, next));
  return at >= 0 ? refs.slice(0, at + 1) : [...refs.slice(-(MAX - 1)), next];
}

/** Enlaces a la ficha de un registro. El listado registra cómo abrirla en su panel; abrir en otra pestaña lleva a su módulo. */
@Injectable()
export class SheetLinks {
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  open: ((ref: SheetRef) => void) | null = null;
  /** Con la ruta base del sitio: la demo publicada vive en una subcarpeta. */
  href(ref: SheetRef) { return this.location.prepareExternalUrl(this.router.serializeUrl(this.router.createUrlTree([routeOf(moduleById(ref.module))], { queryParams: { ficha: ref.id } }))); }
  click(e: MouseEvent, ref: SheetRef) {
    if (e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || !this.open) return;
    e.preventDefault(); this.open(ref);
  }
}
