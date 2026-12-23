import { ChangeDetectionStrategy, Component, computed, inject, input, model, resource, signal } from '@angular/core';
import { AlertComponent } from '@zonacards/ui/alert';
import { AutocompleteComponent, AutocompletePick } from '@zonacards/ui/autocomplete';
import { ButtonDirective } from '@zonacards/ui/button';
import { ChipComponent } from '@zonacards/ui/chip';
import { MIME, downloadBlob, toXlsx } from '@zonacards/ui/core';
import { FieldComponent } from '@zonacards/ui/field';
import { IconComponent } from '@zonacards/ui/icon';
import { ZcOption } from '@zonacards/ui/listbox';
import { SelectComponent } from '@zonacards/ui/select';
import { SessionService } from '../../core/auth/session.service';
import { PROGRAM } from '../../core/config/program-config';
import { FormatService } from '../../core/format/format.service';
import { errorMessage } from '../../core/http/app-error';
import { ResourceApi } from './resource-api.service';
import { FieldDef, GuestPick, Guests, ImportRowError } from './resource.model';

const NONE: Guests = { segmentos: [], vines: [], participantes: [] };
/** Elegidos a la vista de entrada: una lista de Excel puede traer cientos. */
const FEW = 8;
type Kind = 'participantes' | 'vines';

/** A quiénes se invita: por segmento, por participante, por VIN o con una lista en Excel. Se combinan y el total no repite personas. */
@Component({
  selector: 'app-guests-field',
  imports: [AlertComponent, AutocompleteComponent, ButtonDirective, ChipComponent, FieldComponent, IconComponent, SelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block min-w-0' },
  template: `
    <div [id]="controlId()" tabindex="-1" role="group" class="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-5 outline-none" [attr.aria-label]="field().label">
      <p class="text-body-sm text-muted">Combina las opciones que necesites. Quien llegue por más de una cuenta una sola vez.</p>
      @if (uses('catalogos')) {
        <zc-field label="Segmentos" hint="Quien entre después a un segmento elegido también queda invitado.">
          <zc-select [options]="segments()" [multiple]="true" placeholder="Elige uno o más" [value]="value().segmentos" (valueChange)="set({ segmentos: $any($event) ?? [] })" />
        </zc-field>
      }
      @for (k of kinds(); track k.id) {
        <div class="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2">
          @if (k.search) {
            <zc-field [label]="k.label" [reserve]="false">
              <zc-autocomplete [search]="k.search" [placeholder]="k.placeholder" [value]="text()[k.id]" (valueChange)="write(k.id, $event)" (picked)="add(k.id, $event)" />
            </zc-field>
          } @else { <span class="text-body-sm font-medium">{{ k.label }}</span> }
          @if (value()[k.id].length) {
            <ul class="m-0 flex list-none flex-wrap items-center gap-2 p-0" [attr.aria-label]="k.label + ' elegidos'">
              @for (g of open()[k.id] ? value()[k.id] : value()[k.id].slice(0, few); track g.id) { <li class="min-w-0 max-w-full"><zc-chip [label]="g.nombre" [removable]="true" (remove)="drop(k.id, g.id)" /></li> }
              @if (value()[k.id].length > few) {
                <li><button type="button" zcButton variant="ghost" size="sm" [attr.aria-expanded]="open()[k.id]" (click)="toggle(k.id)">{{ open()[k.id] ? 'Ver menos' : 'Ver ' + fmt.number(value()[k.id].length - few) + ' más' }}</button></li>
                <li><button type="button" zcButton variant="ghost" size="sm" [attr.aria-label]="'Quitar todos: ' + k.label" (click)="clear(k.id)">Quitar todos</button></li>
              }
            </ul>
          }
        </div>
      }
      @if (canList()) {
        <div class="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3">
          <div class="flex flex-wrap items-center gap-3">
            <div class="min-w-0 flex-1 basis-56"><p class="text-body-sm font-medium">Lista en Excel</p><p class="text-caption text-muted">{{ listHint }}</p></div>
            <div class="flex flex-wrap gap-2">
              <button type="button" zcButton variant="outline" size="sm" [loading]="reading()" (click)="file.click()"><zc-icon name="s:upload-minimalistic" [size]="16" />Subir lista</button>
              <button type="button" zcButton variant="ghost" size="sm" (click)="template()"><zc-icon name="s:download-minimalistic" [size]="16" />Plantilla</button>
            </div>
          </div>
          <input #file type="file" class="hidden" accept=".xlsx" aria-hidden="true" tabindex="-1" (change)="upload(file)" />
          <div aria-live="polite" class="empty:hidden">
            @if (result(); as r) {
              <zc-alert [tone]="r.tone" [title]="r.title">
                @if (r.errors.length) {
                  <ul class="m-0 grid gap-1 pl-4">@for (e of r.errors.slice(0, 5); track $index) { <li>Fila {{ e.fila }}, {{ e.columna }}: {{ e.mensaje }}</li> }</ul>
                  @if (r.errors.length > 5) { <p class="mt-1">Y {{ fmt.number(r.errors.length - 5) }} filas más.</p> }
                } @else { {{ r.text }} }
              </zc-alert>
            }
          </div>
        </div>
      }
      <div class="flex min-w-0 items-start gap-3 rounded-md bg-surface-2 p-4" role="status">
        <zc-icon name="s:users-group-rounded" [size]="24" class="mt-0.5 shrink-0" />
        <div class="grid min-w-0 gap-1">
          <p class="font-semibold num">{{ totalText() }}</p>
          @for (d of details(); track d.text) { <p class="text-body-sm" [class]="d.warn ? 'text-warning' : 'text-muted'">{{ d.text }}</p> }
        </div>
      </div>
      @if (error()) { <p class="flex items-start gap-1.5 text-caption text-danger" role="alert"><zc-icon name="s:danger-circle" [size]="16" class="mt-0.5 shrink-0" />{{ error() }}</p> }
    </div>`,
})
export class GuestsFieldComponent {
  private readonly api = inject(ResourceApi);
  private readonly session = inject(SessionService);
  private readonly off = inject(PROGRAM).modulos.desactivados;
  readonly fmt = inject(FormatService);
  readonly field = input.required<FieldDef>();
  readonly controlId = input.required<string>();
  readonly error = input<string | null>(null);
  /** El evento que se edita: avisa si alguien ya inscrito quedaría fuera. */
  readonly record = input<number | null>(null);
  readonly value = model<Guests>(NONE);
  readonly few = FEW;
  readonly uses = (id: string) => !this.off.includes(id);
  private readonly sees = (id: string) => this.uses(id) && this.session.can(id);

  private readonly catalogs = this.api.lookup(() => (this.uses('catalogos') ? 'catalogos' : undefined));
  readonly segments = computed<ZcOption<unknown>[]>(() => (this.catalogs.hasValue() ? this.catalogs.value() : []).map(o => ({ value: o.value, label: o.label })));
  readonly text = signal<Record<Kind, string>>({ participantes: '', vines: '' });
  readonly open = signal<Record<Kind, boolean>>({ participantes: false, vines: false });
  /** Sin permiso para ver un módulo no se puede buscar en él, pero lo ya elegido se conserva. */
  readonly kinds = computed(() => [
    { id: 'participantes' as const, label: 'Participantes', placeholder: 'Busca por nombre, documento o correo', search: this.sees('participantes') ? this.findPeople : null },
    { id: 'vines' as const, label: 'VIN', placeholder: 'Busca un VIN', search: this.sees('vin') ? this.findVin : null },
  ].filter(k => k.search || this.value()[k.id].length));

  private async find(module: string, q: string, option: (r: Record<string, unknown>) => { nombre: string; detail: string }, chosen: Kind): Promise<ZcOption<GuestPick>[]> {
    const taken = new Set(this.value()[chosen].map(x => x.id));
    const { data } = await this.api.listOnce({ module }, { q, filters: { estado: '1' }, sort: 'id', desc: false, page: 1, size: 10 }).catch(() => ({ data: [] }));
    return data.filter(r => !taken.has(r.id)).map(r => { const o = option(r); return { value: { id: r.id, nombre: o.nombre }, label: o.nombre, description: o.detail }; });
  }
  private readonly findPeople = (q: string) => this.find('participantes', q, r => ({ nombre: `${r['nombres']} ${r['apellidoPaterno']}`, detail: `${r['tipoDocumento']} ${r['nroDocumento']}` }), 'participantes');
  private readonly findVin = (q: string) => this.find('vin', q, r => ({ nombre: String(r['vin']), detail: String(r['participante'] ?? (r['asignacion'] === 'asignado' ? 'Con participante' : 'Sin participante')) }), 'vines');

  set(part: Partial<Guests>) { this.value.set({ ...this.value(), ...part }); }
  write(k: Kind, v: string) { this.text.update(t => ({ ...t, [k]: v })); }
  add(k: Kind, p: AutocompletePick<unknown>) {
    if (p.kind !== 'option') return; const g = p.option.value as GuestPick;
    if (!this.value()[k].some(x => x.id === g.id)) this.set({ [k]: [...this.value()[k], g] });
    // El componente escribe lo elegido en su texto: aquí queda libre para buscar al siguiente.
    setTimeout(() => this.write(k, ''));
  }
  drop(k: Kind, id: number) { this.set({ [k]: this.value()[k].filter(x => x.id !== id) }); }
  clear(k: Kind) { this.set({ [k]: [] }); }
  toggle(k: Kind) { this.open.update(o => ({ ...o, [k]: !o[k] })); }

  // ---- Lista en Excel ----
  readonly canList = computed(() => this.sees('participantes'));
  readonly columns = this.uses('vin') ? ['VIN', 'Nro documento'] : ['Nro documento'];
  readonly listHint = this.uses('vin') ? 'Una fila por persona, con su VIN o su número de documento.' : 'Una fila por persona, con su número de documento.';
  readonly reading = signal(false);
  readonly result = signal<{ tone: 'success' | 'warning' | 'danger'; title: string; text: string; errors: readonly ImportRowError[] } | null>(null);
  template() { downloadBlob(toXlsx([this.columns]), 'lista-invitados.xlsx', MIME.xlsx); }
  async upload(el: HTMLInputElement) {
    const file = el.files?.[0]; el.value = ''; if (!file || this.reading()) return;
    this.reading.set(true); this.result.set(null);
    try {
      const r = await this.api.readGuests(file); const now = this.value();
      const join = (a: GuestPick[], b: GuestPick[]) => [...a, ...b.filter(x => !a.some(y => y.id === x.id))];
      const next = { ...now, vines: join(now.vines, r.vines), participantes: join(now.participantes, r.participantes) };
      const added = next.vines.length + next.participantes.length - now.vines.length - now.participantes.length; if (added) this.value.set(next);
      const bad = r.errores.length;
      this.result.set({
        tone: bad ? (added ? 'warning' : 'danger') : 'success', errors: r.errores, text: added ? 'Revisa el total antes de guardar.' : 'Todos ya estaban elegidos.',
        title: (added === 1 ? 'Se agregó 1 invitado' : `Se agregaron ${this.fmt.number(added)} invitados`) + (bad ? `, ${this.fmt.number(bad)} ${bad === 1 ? 'fila' : 'filas'} sin reconocer` : ''),
      });
    } catch (e) { this.result.set({ tone: 'danger', title: 'No se pudo leer la lista', text: errorMessage(e), errors: [] }); } finally { this.reading.set(false); }
  }

  // ---- Total ----
  private readonly count = resource({
    params: () => { const g = this.value(); return g.segmentos.length || g.vines.length || g.participantes.length ? { g, id: this.record() } : undefined; },
    loader: async ({ params, abortSignal }) => { await new Promise(r => setTimeout(r, 200)); return abortSignal.aborted ? null : this.api.countGuests(params.g, params.id); },
  });
  private readonly n = computed(() => (this.count.hasValue() ? this.count.value() : null));
  readonly totalText = computed(() => {
    if (this.count.error()) return 'No se pudo contar a los invitados'; if (this.count.isLoading()) return 'Contando invitados…';
    const t = this.n()?.total ?? 0; return t === 1 ? '1 persona invitada' : `${this.fmt.number(t)} personas invitadas`;
  });
  readonly details = computed(() => {
    const c = this.n(); if (!c || this.count.isLoading()) return []; const say = (n: number, one: string, many: string) => (n === 1 ? one : `${this.fmt.number(n)} ${many}`);
    return [
      c.repetidos ? { warn: false, text: say(c.repetidos, '1 llegaba por más de una opción y se cuenta una vez.', 'llegaban por más de una opción y se cuentan una vez.') } : null,
      c.sinParticipante ? { warn: false, text: say(c.sinParticipante, '1 VIN todavía no tiene participante: quedará invitado cuando se registre.', 'VIN todavía no tienen participante: quedarán invitados cuando se registren.') } : null,
      c.inscritosFuera ? { warn: true, text: say(c.inscritosFuera, '1 persona ya inscrita no está entre los invitados. Conserva su inscripción.', 'personas ya inscritas no están entre los invitados. Conservan su inscripción.') } : null,
    ].filter(x => x !== null);
  });
}
