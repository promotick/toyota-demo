import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { BadgeComponent } from '@zonacards/ui/badge';
import { IconComponent } from '@zonacards/ui/icon';
import { FormatService } from '../../core/format/format.service';
import { RemoteImageComponent } from '../ui/remote-image.component';
import { isWebUrl } from './form-builder';
import { ColumnDef } from './resource.model';
import { isEmpty } from './resource.util';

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
    case 'list': return Array.isArray(v) ? v.join(', ') : String(v);
    default: return String(v);
  }
}

/** Un dato en tabla, tarjeta o detalle. El tipo de la columna decide cómo se dibuja. */
@Component({
  selector: 'app-value',
  imports: [BadgeComponent, IconComponent, RemoteImageComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'min-w-0' },
  template: `
    @if (empty()) { <span class="text-muted">{{ column().empty ?? '—' }}</span> }
    @else {
      @switch (column().type) {
        @case ('image') { <app-image [src]="text()" class="h-10 w-16 rounded-sm" /> }
        @case ('boolean') { <zc-badge [tone]="value() ? 'success' : 'neutral'" [icon]="value() ? 's:check-circle' : 's:close-circle'">{{ text() }}</zc-badge> }
        @case ('link') {
          @if (safeUrl(); as url) {
            <a [href]="url" target="_blank" rel="noopener noreferrer" class="relative inline-flex min-h-6 max-w-[220px] min-w-0 items-center gap-1 text-fg underline underline-offset-2">
              <span class="truncate">{{ host() }}</span><zc-icon name="l:external-link" [size]="16" class="shrink-0" /><span class="sr-only">(se abre en otra pestaña)</span>
            </a>
          } @else { <span class="break-words">{{ text() }}</span> }
        }
        @case ('note') { <span class="break-words whitespace-pre-line">{{ text() }}</span> }
        @case ('datetime') { <span class="num">{{ text() }}</span> }
        @default { <span class="num" [class]="clamp() ? 'block max-w-[260px] truncate' : 'break-words'" [title]="clamp() ? text() : ''">{{ text() }}</span> }
      }
    }`,
})
export class ValueComponent {
  private readonly fmt = inject(FormatService);
  readonly column = input.required<ColumnDef>();
  readonly value = input<unknown>();
  /** Una sola línea (tabla y tarjeta). */
  readonly clamp = input(false);
  readonly empty = computed(() => isEmpty(this.value()));
  readonly text = computed(() => textOf(this.column(), this.value(), this.fmt));
  readonly safeUrl = computed(() => (isWebUrl(this.value()) ? String(this.value()) : null));
  readonly host = computed(() => { const u = this.safeUrl(); return u ? new URL(u).host.replace(/^www\./, '') : ''; });
}
