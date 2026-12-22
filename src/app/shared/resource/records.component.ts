import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { BadgeComponent } from '@zonacards/ui/badge';
import { IconComponent, IconName } from '@zonacards/ui/icon';
import { phoneLabel } from './field-values';
import { FieldDef } from './resource.model';
import { isEmpty } from './resource.util';

/** Los registros de un campo de lista en la ficha: el primer dato es el título, el segundo va debajo, los interruptores son etiquetas y el resto se lee con su ícono. */
@Component({
  selector: 'app-records',
  imports: [BadgeComponent, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block min-w-0' },
  template: `
    @if (items().length) {
      <ul class="m-0 grid list-none grid-cols-[minmax(0,1fr)] gap-3 p-3" [class]="wide() ? 'lg:grid-cols-2' : ''">
        @for (r of items(); track $index) {
          <li class="grid min-w-0 gap-2 rounded-md border border-border p-3 text-body-sm">
            <div class="min-w-0"><p class="break-words font-semibold">{{ r.title }}</p><p class="break-words text-caption text-muted">{{ r.subtitle }}</p></div>
            @if (r.tags.length) { <div class="flex flex-wrap gap-1.5">@for (t of r.tags; track t) { <zc-badge tone="success">{{ t }}</zc-badge> }</div> }
            @for (l of r.lines; track l.label) {
              <p class="flex min-w-0 items-center gap-2"><zc-icon [name]="l.icon" [size]="16" class="shrink-0 text-muted" /><span class="sr-only">{{ l.label }}:</span>@if (l.href) { <a class="num inline-block min-h-6 min-w-0 break-all leading-6 text-fg underline underline-offset-2" [href]="l.href">{{ l.text }}</a> } @else { <span class="min-w-0 break-words">{{ l.text }}</span> }</p>
            }
          </li>
        }
      </ul>
    } @else { <p class="p-3 text-body-sm text-muted">Ninguno por ahora.</p> }`,
})
export class RecordsComponent {
  readonly fields = input.required<readonly FieldDef[]>();
  readonly value = input<unknown>();
  /** A todo el ancho de una página: de a dos. */
  readonly wide = input(false);
  readonly items = computed(() => ((this.value() as Record<string, unknown>[] | null) ?? []).map(r => {
    const [title, subtitle, ...rest] = this.fields();
    return {
      title: String(r[title.id] ?? ''), subtitle: String(r[subtitle.id] ?? ''), tags: rest.filter(f => f.type === 'switch' && r[f.id]).map(f => f.short ?? f.label),
      lines: rest.filter(f => f.type !== 'switch' && !isEmpty(r[f.id])).map(f => {
        const v = String(r[f.id]); const phone = f.type === 'phone'; const mail = f.type === 'email';
        return { label: f.label, icon: (phone ? 's:phone' : mail ? 's:letter' : 's:info-circle') as IconName, text: phone ? phoneLabel(v) : v, href: phone ? `tel:${v}` : mail ? `mailto:${v}` : '' };
      }),
    };
  }));
}
