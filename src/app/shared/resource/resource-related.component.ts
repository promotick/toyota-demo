import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ButtonDirective } from '@zonacards/ui/button';
import { IconComponent } from '@zonacards/ui/icon';
import { SkeletonComponent } from '@zonacards/ui/skeleton';
import { StateComponent } from '@zonacards/ui/state';
import { moduleById, routeOf } from '../../core/access/modules';
import { SessionService } from '../../core/auth/session.service';
import { PROGRAM } from '../../core/config/program-config';
import { FormatService } from '../../core/format/format.service';
import { AppError } from '../../core/http/app-error';
import { GroupCardComponent } from '../ui/group-card.component';
import { RemoteImageComponent } from '../ui/remote-image.component';
import { ResourceApi } from './resource-api.service';
import { ResourceDef, Row } from './resource.model';
import { relatedFilters } from './resource.util';
import { StatusBadgeComponent } from './status-badge.component';
import { SheetLinks } from './sheet-links';

/** Lo que otros módulos tienen de este registro: los primeros de cada grupo y el paso a su listado ya filtrado. */
@Component({
  selector: 'app-resource-related',
  imports: [NgTemplateOutlet, RouterLink, GroupCardComponent, RemoteImageComponent, StatusBadgeComponent, ButtonDirective, IconComponent, SkeletonComponent, StateComponent],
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
      <div class="grid grid-cols-[minmax(0,1fr)] gap-4">
        @for (g of groups(); track g.id) {
          <app-group-card [heading]="g.title" [icon]="g.icon" [count]="g.count">
            @if (g.link && g.total) { <a groupAside zcButton variant="ghost" size="sm" class="shrink-0" [routerLink]="g.link" [queryParams]="g.query" [attr.aria-label]="'Ver todo: ' + g.title">Ver todo</a> }
            @if (g.items.length) {
              <ul class="m-0 list-none p-1">
                @for (i of g.items; track $index) {
                  <li>
                    @if (i.ref; as ref) {
                      <a class="flex min-h-14 items-center gap-3 rounded-md p-2 text-fg no-underline hover:bg-(--state-hover-bg)" [href]="sheets.href(ref)" (click)="sheets.click($event, ref)">
                        <ng-container [ngTemplateOutlet]="item" [ngTemplateOutletContext]="{ $implicit: i, thumbs: g.thumbs }" />
                        <zc-icon name="l:chevron-right" [size]="16" class="shrink-0 text-muted" />
                      </a>
                    } @else { <div class="flex min-h-14 items-center gap-3 p-2"><ng-container [ngTemplateOutlet]="item" [ngTemplateOutletContext]="{ $implicit: i, thumbs: g.thumbs }" /></div> }
                  </li>
                }
              </ul>
            } @else { <p class="p-3 text-body-sm text-muted">Ninguno por ahora.</p> }
          </app-group-card>
        }
      </div>
    }
    <ng-template #item let-i let-thumbs="thumbs">
      @if (thumbs) { <app-image class="size-10 shrink-0 rounded-md" [src]="i.image" /> }
      <span class="min-w-0 flex-1"><span class="block break-words text-body-sm font-medium">{{ i.title }}</span>@if (i.detail) { <span class="block break-words text-caption text-muted">{{ i.detail }}</span> }</span>
      @if (i.off) { <app-status class="shrink-0" [active]="false" /> }
    </ng-template>`,
})
export class ResourceRelatedComponent {
  private readonly fmt = inject(FormatService);
  private readonly program = inject(PROGRAM);
  private readonly session = inject(SessionService);
  readonly sheets = inject(SheetLinks);
  readonly def = input.required<ResourceDef>();
  readonly row = input.required<Row>();
  readonly res = inject(ResourceApi).related(this.def, () => this.row().id);
  readonly error = computed(() => (this.res.error() as AppError | undefined) ?? null);
  readonly groups = computed(() => (this.res.hasValue() ? this.res.value() : []).map(g => {
    const rel = this.def().related?.find(r => r.module === g.grupo);
    return {
      id: g.grupo, icon: moduleById(g.grupo).icon, thumbs: g.registros.some(x => x.imagen), total: g.total, count: this.fmt.number(g.total),
      title: rel ? rel.title ?? this.program.recursos[rel.module]?.titulo ?? moduleById(rel.module).nombre : 'Cambios que hizo en el panel',
      link: rel ? routeOf(moduleById(rel.module)) : this.session.can('cambios') ? routeOf(moduleById('cambios')) : null,
      query: rel ? Object.fromEntries(Object.entries(relatedFilters(rel, this.row(), this.fmt.today())).map(([k, v]) => ['f.' + k, v])) : { 'f.usuarioId': this.row().id },
      items: g.registros.map(r => ({
        title: r.titulo, image: r.imagen ?? null, off: r.estado === false, ref: r.modulo && r.id !== undefined ? { module: r.modulo, id: r.id } : null,
        detail: [r.detalle, r.fecha ? (r.fecha.includes('T') ? this.fmt.dateTime(r.fecha) : this.fmt.date(r.fecha)) : ''].filter(Boolean).join(' · '),
      })),
    };
  }));
}
