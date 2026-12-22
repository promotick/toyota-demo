import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BadgeComponent } from '@zonacards/ui/badge';
import { IconComponent } from '@zonacards/ui/icon';
import { moduleById, routeOf } from '../../core/access/modules';
import { SessionService } from '../../core/auth/session.service';
import { FormatService } from '../../core/format/format.service';
import { RemoteImageComponent } from '../ui/remote-image.component';
import { phoneLabel } from './field-values';
import { isWebUrl } from './form-builder';
import { ColumnDef, Row } from './resource.model';
import { isEmpty } from './resource.util';
import { Photo, htmlText } from './rich-text';
import { SheetLinks, SheetRef } from './sheet-links';

/** Texto de un dato según el tipo de su columna. También lo usan la descarga y el detalle. */
export function textOf(c: ColumnDef, v: unknown, f: FormatService): string {
  if (isEmpty(v)) return '—';
  switch (c.type) {
    case 'number': return c.id === 'id' || c.id.endsWith('Id') ? String(v) : f.number(Number(v));
    case 'money': return f.money(Number(v));
    case 'percent': return `${f.number(Number(v))} %`;
    case 'date': return f.date(String(v));
    case 'datetime': return f.dateTime(String(v));
    case 'boolean': return v ? 'Sí' : 'No';
    case 'state': return c.states?.[String(v)]?.label ?? String(v);
    case 'phone': return phoneLabel(v);
    case 'html': return htmlText(v);
    case 'steps': return (v as string[]).map((x, i) => `${i + 1}. ${x}`).join('\n');
    case 'photos': { const n = (v as Photo[]).length; return `${n} ${n === 1 ? 'foto' : 'fotos'}`; }
    case 'list': return Array.isArray(v) ? v.join(', ') : String(v);
    default: return String(v);
  }
}

/** Un dato en tabla, tarjeta o detalle. El tipo de la columna decide cómo se dibuja. */
@Component({
  selector: 'app-value',
  imports: [RouterLink, BadgeComponent, IconComponent, RemoteImageComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'min-w-0' },
  template: `
    @if (empty()) { <span class="text-muted">{{ column().empty ?? '—' }}</span> }
    @else if (links().length) {
      <span [class]="clamp() ? 'block max-w-[260px] truncate' : ''">@for (l of links(); track $index) {@if (!$first) {<span>, </span>}@if (l.ref; as ref) {<a class="{{ linkClass }}" [href]="sheets.href(ref)" [title]="clamp() ? l.text : ''" (click)="sheets.click($event, ref)">{{ l.text }}</a>} @else {<a class="num {{ linkClass }}" [routerLink]="l.path" [queryParams]="l.query" [attr.aria-label]="l.label">{{ l.text }}</a>}}</span>
    } @else {
      @switch (column().type) {
        @case ('image') { <app-image [src]="text()" class="h-10 w-16 rounded-sm" /> }
        @case ('boolean') { <zc-badge [tone]="value() ? 'success' : 'neutral'" [icon]="value() ? 's:check-circle' : 's:close-circle'">{{ text() }}</zc-badge> }
        @case ('state') { <zc-badge [tone]="state()?.tone ?? 'neutral'" [icon]="state()?.icon ?? 's:info-circle'">{{ text() }}</zc-badge> }
        @case ('link') {
          @if (safeUrl(); as url) {
            <a [href]="url" target="_blank" rel="noopener noreferrer" class="relative inline-flex min-h-6 max-w-[220px] min-w-0 items-center gap-1 text-fg underline underline-offset-2">
              <span class="truncate">{{ host() }}</span><zc-icon name="l:external-link" [size]="16" class="shrink-0" /><span class="sr-only">(se abre en otra pestaña)</span>
            </a>
          } @else { <span class="break-words">{{ text() }}</span> }
        }
        @case ('note') { <span [class]="clamp() ? 'line-clamp-2 min-w-44 max-w-[420px] whitespace-normal' : 'break-words whitespace-pre-line'" [title]="clamp() ? text() : ''">{{ text() }}</span> }
        @case ('html') {
          <!-- Angular limpia lo que recibe innerHTML: nunca se confía en que el servidor ya lo hizo. -->
          @if (clamp()) { <span class="line-clamp-2 min-w-44 max-w-[420px] whitespace-normal" [title]="text()">{{ text() }}</span> } @else { <div class="app-prose break-words font-normal" [innerHTML]="value()"></div> }
        }
        @case ('steps') {
          @if (clamp()) { <span class="line-clamp-2 min-w-44 max-w-[420px] whitespace-normal" [title]="text()">{{ text() }}</span> }
          @else { <ol class="m-0 grid list-none grid-cols-[minmax(0,1fr)] gap-2 p-0">@for (s of $any(value()); track $index) { <li class="flex min-w-0 gap-2"><span class="num grid size-6 shrink-0 place-items-center rounded-full bg-surface-2 text-caption font-semibold">{{ $index + 1 }}</span><span class="min-w-0 pt-0.5 break-words">{{ s }}</span></li> }</ol> }
        }
        @case ('photos') {
          @if (clamp()) { <span class="num">{{ text() }}</span> }
          @else { <ul class="m-0 grid list-none grid-cols-2 gap-2 p-0 sm:grid-cols-3">@for (p of $any(value()); track $index) { <li class="min-w-0"><app-image class="aspect-[4/3] w-full rounded-sm" [src]="p.src" [alt]="p.alt" /></li> }</ul> }
        }
        @case ('datetime') { <span class="num">{{ text() }}</span> }
        @default { <span class="num" [class]="!clamp() ? 'break-words' : column().wide ? 'line-clamp-2 min-w-44 max-w-[420px] whitespace-normal' : 'block max-w-[260px] truncate'" [title]="clamp() ? text() : ''">{{ text() }}</span> }
      }
    }`,
})
export class ValueComponent {
  private readonly fmt = inject(FormatService);
  private readonly session = inject(SessionService);
  readonly sheets = inject(SheetLinks);
  readonly linkClass = 'relative inline-block min-h-6 max-w-full truncate align-bottom leading-6 text-inherit underline decoration-border-strong underline-offset-2 hover:decoration-current';
  readonly column = input.required<ColumnDef>();
  readonly value = input<unknown>();
  /** Con la fila, un dato que viene de otro módulo enlaza a ese registro, si la persona puede verlo. En tarjetas no se pasa: toda la tarjeta ya abre la ficha. */
  readonly row = input<Row>();
  /** Una sola línea (tabla y tarjeta). */
  readonly clamp = input(false);
  readonly empty = computed(() => isEmpty(this.value()));
  readonly text = computed(() => textOf(this.column(), this.value(), this.fmt));
  readonly state = computed(() => this.column().states?.[String(this.value())]);
  readonly links = computed<{ text: string; ref?: SheetRef; path?: string; query?: Record<string, string>; label?: string }[]>(() => {
    const { ref, count, header } = this.column(); const r = this.row(); const module = ref ? ref.module ?? String(r?.[ref.from] ?? '') : count?.module;
    if (!r || !module || !this.session.can(module)) return [];
    if (count) return Number(this.value()) > 0 ? [{ text: this.text(), path: routeOf(moduleById(count.module)), query: { ['f.' + count.filter]: String(r.id) }, label: `${header}: ver ${this.text()}` }] : [];
    const ids = [r[ref!.id]].flat(); const texts = [this.value()].flat().map(String);
    // Una lista enlaza solo si cada nombre trae su ID.
    return ids.length === texts.length && ids.every(i => typeof i === 'number') ? ids.map((id, i) => ({ text: texts[i], ref: { module, id: id as number } })) : [];
  });
  readonly safeUrl = computed(() => (isWebUrl(this.value()) ? String(this.value()) : null));
  readonly host = computed(() => { const u = this.safeUrl(); return u ? new URL(u).host.replace(/^www\./, '') : ''; });
}
