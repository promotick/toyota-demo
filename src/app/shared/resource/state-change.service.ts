import { Injectable, inject } from '@angular/core';
import { ConfirmService } from '@zonacards/ui/unsaved';
import { PROGRAM } from '../../core/config/program-config';
import { FormatService } from '../../core/format/format.service';
import { ResourceApi } from './resource-api.service';
import { ResourceDef } from './resource.model';
import { applyProgram } from './resource.util';
import { RESOURCE_LOOKUP } from './sheet-links';
import { DependentLine, StateDialogComponent } from './state-dialog.component';

/** Confirmar un cambio de estado, igual en el listado y en la página de un registro. */
@Injectable({ providedIn: 'root' })
export class StateChange {
  private readonly api = inject(ResourceApi);
  private readonly confirm = inject(ConfirmService);
  private readonly fmt = inject(FormatService);
  private readonly program = inject(PROGRAM);
  private readonly lookup = inject(RESOURCE_LOOKUP);

  /** Al desactivar algo de lo que dependen registros activos, primero se muestra cuáles. Devuelve lo que también cambia, o `null` si se cancela. */
  async ask(dialog: StateDialogComponent, d: ResourceDef, title: string, confirmLabel: string, ids: readonly number[], on: boolean): Promise<DependentLine[] | null> {
    let note = '';
    if (!on && d.dependents?.length) {
      try {
        const lines = await Promise.all((await this.api.impact(d, ids)).map(async x => ({ module: x.modulo, total: x.total, name: await this.namesOf(x.modulo, x.total), hides: d.dependents!.find(y => y.module === x.modulo)?.hides })));
        if (lines.length) { const also = await dialog.ask(title, confirmLabel, lines); return also && lines.filter(l => also.includes(l.module)); }
      } catch { note = 'No pudimos revisar si otros registros dependen de esto. '; }
    }
    // El rojo queda para lo que no se puede deshacer.
    return (await this.confirm.ask({ title, text: note + 'El cambio se aplica de inmediato y puedes revertirlo cuando quieras.', confirmLabel, cancelLabel: 'Cancelar', confirmVariant: 'primary' })) ? [] : null;
  }
  private async namesOf(module: string, n: number) { const raw = await this.lookup(module); if (!raw) return module; const d = applyProgram(raw, this.program); return n === 1 ? d.singular : d.plural; }
  alsoText(also: readonly DependentLine[]) { return also.length ? { text: `También: ${also.map(l => `${this.fmt.number(l.total)} ${l.name}`).join(' y ')}.` } : {}; }
}
