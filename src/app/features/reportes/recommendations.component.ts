import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, ElementRef, Injector, afterNextRender, computed, inject, input, output, signal } from '@angular/core';
import { AlertComponent } from '@zonacards/ui/alert';
import { ButtonDirective } from '@zonacards/ui/button';
import { FieldComponent } from '@zonacards/ui/field';
import { IconComponent } from '@zonacards/ui/icon';
import { RichTextComponent } from '@zonacards/ui/rich-text';
import { ToastService } from '@zonacards/ui/toast';
import { ConfirmService } from '@zonacards/ui/unsaved';
import { firstValueFrom } from 'rxjs';
import { moduleById } from '../../core/access/modules';
import { SessionService } from '../../core/auth/session.service';
import { PROGRAM } from '../../core/config/program-config';
import { FormatService } from '../../core/format/format.service';
import { errorMessage } from '../../core/http/app-error';
import { htmlLength, htmlText } from '../../shared/resource/rich-text';
import { MAX_RECOMMENDATIONS, Recommendations } from './reporte-mensual.model';

/** Lo que el equipo escribe para el cliente en el reporte de un mes. Se edita aquí mismo, con las cifras a la vista. */
@Component({
  selector: 'app-recommendations',
  imports: [AlertComponent, ButtonDirective, FieldComponent, IconComponent, RichTextComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.hidden]': '!saved() && !canEdit' },
  template: `
    <section class="min-w-0 rounded-lg border border-border bg-surface p-4 md:p-6" aria-labelledby="recomendaciones">
      <div class="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div class="min-w-0"><h2 id="recomendaciones" class="text-title-sm font-semibold">Recomendaciones</h2><p class="text-body-sm text-muted">Diagnóstico y plan de comunicación de {{ fmt.month(month()).toLowerCase() }}</p></div>
        @if (canEdit && !editing() && saved()) { <button type="button" zcButton variant="outline" size="sm" class="abrir" (click)="edit()"><zc-icon name="s:pen" [size]="16" />Editar recomendaciones</button> }
      </div>
      <!-- Angular limpia lo que recibe innerHTML. -->
      @if (!editing() && saved()) { <div class="app-prose break-words" [innerHTML]="saved()!.texto"></div> }
      @if (editing()) {
        <form class="grid grid-cols-[minmax(0,1fr)] gap-4" (submit)="$event.preventDefault(); save()">
          @if (failure(); as f) { <zc-alert tone="danger" title="No se pudo guardar">{{ f }}</zc-alert> }
          <zc-field label="Texto para el cliente" hint="El PDF sale con lo último que guardes. Si lo dejas vacío, la sección no aparece." [counter]="length() + '/' + max" [error]="over() ? 'Usa como máximo ' + max + ' caracteres.' : ''">
            <zc-rich-text [maxLength]="max" [value]="text()" (valueChange)="text.set($event)" />
          </zc-field>
          <div class="flex flex-wrap justify-end gap-2">
            @if (previous(); as p) { @if (!length()) { <button type="button" zcButton variant="outline" class="sm:mr-auto" [disabled]="busy()" (click)="text.set(p.texto)"><zc-icon name="s:copy" [size]="16" />Empezar con las de {{ fmt.month(p.mes).toLowerCase() }}</button> } }
            <button type="button" zcButton variant="outline" [disabled]="busy()" (click)="cancel()">Cancelar</button>
            <button type="submit" zcButton [disabled]="over()" [loading]="busy()">Guardar recomendaciones</button>
          </div>
        </form>
      } @else if (!saved()) {
        <!-- A la izquierda: abajo a la derecha salen los avisos, y taparían el botón. -->
        <div class="grid justify-items-start gap-3">
          <p class="text-body-sm text-muted">Aún no hay texto para este mes. Mientras tanto, solo lo ve quien puede editar.</p>
          <button type="button" zcButton variant="outline" size="sm" class="abrir" (click)="edit()"><zc-icon name="s:pen" [size]="16" />Escribir recomendaciones</button>
        </div>
      } @else if (canEdit) { <p class="mt-3 text-caption text-muted">Última edición: {{ saved()!.actualizadoPor }}, {{ fmt.dateTime(saved()!.actualizadoEn) }}</p> }
    </section>`,
})
export class RecommendationsComponent {
  private readonly http = inject(HttpClient);
  private readonly url = `${inject(PROGRAM).api.base}${moduleById('reporte-mensual').path}/recomendaciones`;
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  readonly fmt = inject(FormatService);
  readonly canEdit = inject(SessionService).can('reporte-mensual', 'editar');
  readonly max = MAX_RECOMMENDATIONS;
  /** Mes del corte, AAAA-MM: las de un mes sirven para cualquier corte de ese mes. */
  readonly month = input.required<string>();
  readonly saved = input.required<Recommendations | null>();
  readonly previous = input.required<Recommendations | null>();
  readonly savedChange = output<Recommendations | null>();

  readonly editing = signal(false);
  readonly busy = signal(false);
  readonly failure = signal('');
  readonly text = signal('');
  readonly length = computed(() => htmlLength(this.text()));
  readonly over = computed(() => this.length() > this.max);
  private start = '';

  dirty() { return this.editing() && this.text() !== this.start; }
  /** Pregunta antes de perder lo escrito. */
  async leave() {
    if (this.dirty() && !(await this.confirm.ask({ title: '¿Descartar lo que escribiste?', text: 'Las recomendaciones quedan como estaban.', confirmLabel: 'Descartar', cancelLabel: 'Seguir editando' }))) return false;
    this.editing.set(false); return true;
  }
  edit() { this.start = this.saved()?.texto ?? ''; this.text.set(this.start); this.failure.set(''); this.editing.set(true); this.focus('[contenteditable]'); }
  async cancel() { if (await this.leave()) this.focus('.abrir'); }
  async save() {
    if (this.busy() || this.over()) return;
    this.busy.set(true); this.failure.set('');
    try {
      const texto = htmlText(this.text()) ? this.text() : '';
      const r = await firstValueFrom(this.http.post<{ recomendaciones: Recommendations | null }>(this.url, { mes: this.month(), texto, version: this.saved()?.version ?? 0 }));
      this.savedChange.emit(r.recomendaciones); this.editing.set(false); this.focus('.abrir');
      this.toast.success(r.recomendaciones ? 'Se guardaron las recomendaciones' : 'Se quitaron las recomendaciones');
    } catch (e) { this.failure.set(errorMessage(e)); } finally { this.busy.set(false); }
  }
  private focus(css: string) { afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(css)?.focus(), { injector: this.injector }); }
}
