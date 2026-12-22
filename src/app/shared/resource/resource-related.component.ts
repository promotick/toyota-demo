import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ButtonDirective } from '@zonacards/ui/button';
import { IconComponent } from '@zonacards/ui/icon';
import { SkeletonComponent } from '@zonacards/ui/skeleton';
import { StateComponent } from '@zonacards/ui/state';
import { moduleById, routeOf } from '../../core/access/modules';
import { PROGRAM } from '../../core/config/program-config';
import { FormatService } from '../../core/format/format.service';
import { AppError } from '../../core/http/app-error';
import { ResourceApi } from './resource-api.service';
import { ResourceDef, Row } from './resource.model';
import { relatedFilters } from './resource.util';
import { SheetLinks } from './sheet-links';

/** Lo que otros módulos tienen de este registro: los primeros de cada grupo y el paso a su listado ya filtrado. */
@Component({
  selector: 'app-resource-related',
  imports: [RouterLink, ButtonDirective, IconComponent, SkeletonComponent, StateComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block min-w-0' },
  template: `
    @if (error(); as e) {
      <zc-state kind="error" icon="s:danger-circle" title="No se pudieron cargar los relacionados" [text]="e.message" [reference]="e.reference">
        <button zcButton variant="outline" (click)="res.reload()"><zc-icon name="s:refresh" [size]="16" />Reintentar</button>
      </zc-state>
    } @else if (!res.hasValue()) {
      <div class="grid gap-4" aria-busy="true"><zc-skeleton variant="block" class="h-32" /><zc-skeleton variant="block" class="h-32" /></div>
    } @else if (!groups().length) {
      <zc-state icon="s:layers" title="Nada que mostrar" text="Tu rol no incluye los módulos relacionados con este registro." />
    } @else {
      <div class="grid grid-cols-[minmax(0,1fr)] gap-6">
        @for (g of groups(); track g.id) {
          <section class="min-w-0" [attr.aria-label]="g.title">
            <div class="flex min-h-9 items-center justify-between gap-3">
              <h3 class="min-w-0 text-body font-semibold">{{ g.title }} <span class="num font-normal text-muted">{{ g.count }}</span></h3>
              @if (g.link && g.total) { <a zcButton variant="ghost" size="sm" class="-mr-3 shrink-0" [routerLink]="g.link" [queryParams]="g.query" [attr.aria-label]="'Ver todo: ' + g.title">Ver todo</a> }
            </div>
            @if (g.items.length) {
              <ul class="m-0 list-none p-0">
                @for (i of g.items; track $index) {
                  <li class="border-b border-border">
                    @if (i.ref; as ref) {
                      <a class="-mx-2 flex min-h-12 items-center gap-3 rounded-sm px-2 py-2 text-fg no-underline hover:bg-(--state-hover-bg)" [href]="sheets.href(ref)" (click)="sheets.click($event, ref)">
                        <span class="min-w-0 flex-1"><span class="block break-words text-body-sm font-medium">{{ i.title }}</span>@if (i.detail) { <span class="block break-words text-caption text-muted">{{ i.detail }}</span> }</span>
                        <zc-icon name="l:chevron-right" [size]="16" class="shrink-0 text-muted" />
                      </a>
                    } @else {
                      <div class="py-2"><span class="block break-words text-body-sm font-medium">{{ i.title }}</span>@if (i.detail) { <span class="block break-words text-caption text-muted">{{ i.detail }}</span> }</div>
                    }
                  </li>
                }
              </ul>
            } @else { <p class="text-body-sm text-muted">Ninguno por ahora.</p> }
          </section>
        }
      </div>
    }`,
})
export class ResourceRelatedComponent {
  private readonly fmt = inject(FormatService);
  private readonly program = inject(PROGRAM);
  readonly sheets = inject(SheetLinks);
  readonly def = input.required<ResourceDef>();
  readonly row = input.required<Row>();
  readonly res = inject(ResourceApi).related(this.def, () => this.row().id);
  readonly error = computed(() => (this.res.error() as AppError | undefined) ?? null);
  readonly groups = computed(() => (this.res.hasValue() ? this.res.value() : []).map(g => {
    const rel = this.def().related?.find(r => r.module === g.grupo);
    return {
      id: g.grupo, total: g.total, count: this.fmt.number(g.total),
      title: rel ? rel.title ?? this.program.recursos[rel.module]?.titulo ?? moduleById(rel.module).nombre : 'Cambios que hizo en el panel',
      link: rel ? routeOf(moduleById(rel.module)) : null,
      query: rel ? Object.fromEntries(Object.entries(relatedFilters(rel, this.row(), this.fmt.today())).map(([k, v]) => ['f.' + k, v])) : {},
      items: g.registros.map(r => ({
        title: r.titulo, ref: r.modulo && r.id !== undefined ? { module: r.modulo, id: r.id } : null,
        detail: [r.detalle, r.fecha ? (r.fecha.includes('T') ? this.fmt.dateTime(r.fecha) : this.fmt.date(r.fecha)) : '', r.estado === false ? 'Inactivo' : ''].filter(Boolean).join(' · '),
      })),
    };
  }));
}
