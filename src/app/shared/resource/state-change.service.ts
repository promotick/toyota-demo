import { Injectable, inject } from '@angular/core';
import { ToastService } from '@zonacards/ui/toast';
import { ConfirmService } from '@zonacards/ui/unsaved';
import { PROGRAM } from '../../core/config/program-config';
import { FormatService } from '../../core/format/format.service';
import { AppError, errorMessage } from '../../core/http/app-error';
import { CancelDialogComponent } from './cancel-dialog.component';
import { ResourceApi } from './resource-api.service';
import { ResourceDef, Row } from './resource.model';
import { applyProgram } from './resource.util';
import { RESOURCE_LOOKUP } from './sheet-links';
import { DependentLine, StateDialogComponent } from './state-dialog.component';

/** Confirmar un cambio de estado, igual en el listado y en la página de un registro. */
@Injectable({ providedIn: 'root' })
export class StateChange {
  private readonly api = inject(ResourceApi);
  private readonly confirm = inject(ConfirmService);
  private readonly fmt = inject(FormatService);
  private readonly toast = inject(ToastService);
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
  /** Anula lo que quede disponible del lote de una fila. Primero dice cuántos son: un mismo Excel puede traer cupones de varios beneficios. */
  async cancelBatch(dialog: CancelDialogComponent, d: ResourceDef, r: Row): Promise<boolean> {
    const b = d.cancel!.batch!; const id = Number(r[b.field]); const name = `«${String(r[b.name])}»`; const count = (n: number) => `${this.fmt.number(n)} ${n === 1 ? d.singular : d.plural}`;
    try {
      const x = await this.api.cancelBatch(d, id); const rest = x.total - x.anulables;
      if (!x.anulables) { this.toast.info('No queda nada por anular', { text: `En el lote ${name} ya no hay ${d.plural} disponibles.` }); return false; }
      const note = `Se ${x.anulables === 1 ? 'anulará' : 'anularán'} ${count(x.anulables)} del lote ${name}${x.grupos > 1 ? `, de ${this.fmt.number(x.grupos)} ${b.acrossName}` : ''}.${rest ? ` ${rest === 1 ? 'El otro no cambia' : `Los otros ${this.fmt.number(rest)} no cambian`}: ya no ${rest === 1 ? 'está disponible' : 'están disponibles'}.` : ''} ${b.note}`;
      const reason = await dialog.ask('¿Anular todo el lote?', note, `Anular ${count(x.anulables)}`); if (!reason) return false;
      const { anulables: n } = await this.api.cancelBatch(d, id, reason); this.toast.success(`Se ${n === 1 ? 'anuló' : 'anularon'} ${count(n)}`, { text: `Lote ${name}.` }); return true;
    } catch (e) { this.toast.error('No se pudo anular el lote', { text: errorMessage(e) + (e instanceof AppError && e.reference ? ` Ref. ${e.reference}` : '') }); return false; }
  }
  private async namesOf(module: string, n: number) { const raw = await this.lookup(module); if (!raw) return module; const d = applyProgram(raw, this.program); return n === 1 ? d.singular : d.plural; }
  alsoText(also: readonly DependentLine[]) { return also.length ? { text: `También: ${also.map(l => `${this.fmt.number(l.total)} ${l.name}`).join(' y ')}.` } : {}; }
}
