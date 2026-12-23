import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { IconComponent } from '@zonacards/ui/icon';
import { OverlayComponent } from '@zonacards/ui/overlay';
import { FormatService } from '../../core/format/format.service';
import { ResourceApi } from '../../shared/resource/resource-api.service';
import { FieldContext } from '../../shared/resource/resource.model';
import { RemoteImageComponent } from '../../shared/ui/remote-image.component';
import { Photo, toSteps } from '../../shared/resource/rich-text';
import { offerLabel, savings } from './oferta';
import { WebviewCardComponent } from './webview-card.component';
import { webChannel, webPrice, webStock, webTint } from './webview';

/**
 * Cómo verá el participante lo que se está escribiendo: la tarjeta del listado y el beneficio abierto, con los textos de la webview.
 * Imita otra aplicación, siempre clara y con el color del programa: por eso no usa los colores del panel ni cambia con el tema oscuro.
 */
@Component({
  selector: 'app-benefit-preview',
  imports: [IconComponent, OverlayComponent, RemoteImageComponent, WebviewCardComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <zc-drawer title="Vista previa" subtitle="Aproximada, con lo que llevas escrito" [open]="open()" (openChange)="$event ? null : close()">
      <div class="grid grid-cols-[minmax(0,1fr)] gap-6">
        <section class="grid grid-cols-[minmax(0,1fr)] gap-2" aria-label="En el listado">
          <h3 class="text-body-sm font-medium text-muted">En el listado</h3>
          <app-webview-card class="w-50 max-w-full" data-preview="card" [values]="values()" [context]="context()" [color]="color()" [image]="image()" />
        </section>
        <section class="grid grid-cols-[minmax(0,1fr)] gap-2" aria-label="Al abrirlo">
          <h3 class="text-body-sm font-medium text-muted">Al abrirlo</h3>
          <div class="w-97.5 max-w-full overflow-hidden rounded-lg border border-border bg-[#f9f9f9] text-[#1a1a1a]" data-preview="detail">
            <div class="flex h-14 items-center border-b border-[#f0f0f0] bg-[#fff] px-4" aria-hidden="true"><span class="grid size-10 place-items-center rounded-full bg-[#f9f9f9]"><zc-icon name="l:arrow-left" [size]="20" /></span></div>
            <div class="relative">
              <app-image class="aspect-[4/3] w-full" [src]="shown().url" [alt]="shown().alt" />
              <div class="absolute inset-x-3 top-3 flex items-start justify-between gap-2 text-[13px] leading-none font-semibold whitespace-nowrap">
                @if (values()['especial'] === true) { <span class="inline-flex items-center gap-1.5 rounded-[5px] rounded-tl-[14px] rounded-br-[14px] px-3.5 py-1.5 text-[#fff]" [style.background]="color()"><zc-icon name="s:magic-stick-3" [size]="16" />Beneficio especial</span> }
                @if (label(); as l) { <span class="ml-auto rounded-[5px] rounded-tl-[14px] rounded-br-[14px] px-3.5 py-2" [style.background]="tint()">{{ l }}</span> }
              </div>
              @if (channel(); as c) { <span class="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-[#000]/75 px-2.5 py-1 text-[12px] leading-4 font-medium text-[#fff]"><zc-icon [name]="c.icon" [size]="16" />{{ c.long }}</span> }
            </div>
            <div class="bg-[#fff] px-4 pt-4 pb-3">
              @if (photos().length > 1) {
                <div class="mb-3 flex gap-2 overflow-x-auto" role="group" aria-label="Fotos">
                  @for (p of photos(); track $index) { <button type="button" class="shrink-0 cursor-pointer overflow-hidden rounded-sm border-2" [style.border-color]="$index === current() ? color() : 'transparent'" [attr.aria-pressed]="$index === current()" [attr.aria-label]="'Foto ' + ($index + 1) + (p.alt ? ': ' + p.alt : '')" (click)="at.set($index)"><app-image class="h-12 aspect-[4/3]" [src]="p.url" /></button> }
                </div>
              }
              <p class="mb-1 text-[20px] leading-7 font-bold break-words">{{ title() }}</p>
              @if (subtitle(); as s) { <p class="mb-3 text-[14px] leading-5 break-words text-[#5c5c5c]">{{ s }}</p> }
              @if (price(); as p) {
                <p class="mb-3 flex flex-wrap items-baseline gap-x-2 gap-y-1"><span class="text-[24px] leading-8 font-bold" [style.color]="color()">{{ p.now }}</span>@if (p.before) { <s class="text-[16px] text-[#6b6b6b]">{{ p.before }}</s> }
                  @if (saved(); as n) { <span class="rounded-[4px] rounded-tl-[10px] rounded-br-[10px] px-2.5 py-1 text-[11px] leading-none font-semibold text-[#fff]" [style.background]="color()">-{{ n }}%</span> }</p>
              }
              @if (until() || stock()) {
                <p class="mb-4 flex flex-wrap items-center gap-x-1.5 text-[12px] leading-4 text-[#5c5c5c]">@if (until(); as u) { <zc-icon name="l:check" [size]="16" [style.color]="color()" /><span>Válido hasta {{ u }}</span> }@if (until() && stock()) { <span aria-hidden="true">•</span> }@if (stock(); as k) { <span [class.font-semibold]="k.low" [style.color]="k.low ? color() : null">{{ k.text }}</span> }</p>
              }
              @if (channel()) { <p class="grid h-14 place-items-center rounded-[8px] rounded-tl-[22px] rounded-br-[22px] text-[16px] font-bold" [style.background]="tint()">Usar beneficio</p> }
              @if (web()) { <p class="mt-3 mb-1 flex items-center justify-center gap-1 text-[14px] leading-5" [style.color]="color()">Visitar página web<zc-icon name="l:external-link" [size]="16" /></p> }
            </div>
            @if (steps().length) {
              <details open class="group mt-2 bg-[#fff]"><summary class="flex cursor-pointer list-none items-center justify-between px-4 py-4 text-[14px] leading-5 font-semibold">¿Cómo usar mi beneficio?<zc-icon name="s:alt-arrow-down" [size]="16" class="group-open:rotate-180" [style.color]="color()" /></summary>
                <ol class="m-0 grid list-none grid-cols-[minmax(0,1fr)] gap-3 px-4 pt-0 pb-4">@for (s of steps(); track $index) { <li class="flex min-w-0 gap-3 text-[14px] leading-5 text-[#5c5c5c]"><span class="num grid size-6 shrink-0 place-items-center rounded-full text-[12px] font-bold text-[#fff]" [style.background]="color()">{{ $index + 1 }}</span><span class="min-w-0 flex-1 break-words pt-0.5">{{ s }}</span></li> }</ol></details>
            }
            @if (terms(); as t) { <details class="group mt-2 bg-[#fff]"><summary class="flex cursor-pointer list-none items-center justify-between px-4 py-4 text-[14px] leading-5 font-semibold">Términos y condiciones<zc-icon name="s:alt-arrow-down" [size]="16" class="group-open:rotate-180" [style.color]="color()" /></summary><p class="px-4 pb-4 text-[14px] leading-5 break-words whitespace-pre-line text-[#5c5c5c]">{{ t }}</p></details> }
            @if (places().length) {
              <section class="mt-2 grid grid-cols-[minmax(0,1fr)] gap-3 bg-[#fff] px-4 py-4" aria-label="Locales participantes">
                <p class="text-[14px] leading-5 font-semibold">Locales participantes</p>
                <p class="text-[14px] leading-5 text-[#5c5c5c]">Disponible en {{ places().length }} {{ places().length === 1 ? 'establecimiento' : 'establecimientos' }}</p>
                <ul class="m-0 list-none rounded-[12px] border border-[#e5e7eb] p-0">
                  @for (l of places(); track l.value) { <li class="flex min-w-0 items-start gap-2 border-b border-[#e4e7ec] p-3 last:border-b-0"><zc-icon name="s:map-point" [size]="20" class="shrink-0" [style.color]="color()" /><span class="grid min-w-0 flex-1 gap-1 text-[14px] leading-5"><span class="font-medium break-words">{{ l.direccion }}</span><span class="text-[#5c5c5c]">{{ l.grupo }}</span></span></li> }
                </ul>
              </section>
            }
          </div>
        </section>
      </div>
    </zc-drawer>`,
})
export class BenefitPreviewComponent {
  private readonly fmt = inject(FormatService);
  private readonly brands = inject(ResourceApi).lookup(() => 'marcas');
  private readonly stores = inject(ResourceApi).lookup(() => 'locales');
  readonly values = input.required<Record<string, unknown>>();
  readonly context = input.required<FieldContext>();
  readonly done = input.required<() => void>();
  readonly open = signal(true);
  close() { this.open.set(false); this.done()(); }

  private text(id: string) { return String(this.values()[id] ?? '').trim(); }
  readonly color = computed(() => String(this.context().iniciales['color'] ?? '#1a1a1a'));
  readonly tint = computed(() => webTint(this.color()));
  readonly title = computed(() => this.text('titulo') || 'Título del beneficio');
  readonly subtitle = computed(() => this.text('subtitulo'));
  readonly label = computed(() => offerLabel(this.values(), this.context().iniciales['etiquetaDescuento'], this.context().money));
  readonly saved = computed(() => savings(this.values()));
  readonly price = computed(() => webPrice(this.values(), this.context().money));
  readonly channel = computed(() => webChannel(this.values()));
  readonly until = computed(() => { const d = this.values()['sinFin'] === true ? '' : this.text('finCampania'); return d ? this.fmt.date(d) : ''; });
  readonly stock = computed(() => webStock(this.values(), this.context().iniciales, n => this.fmt.number(n)));
  readonly web = computed(() => (this.brands.hasValue() ? this.brands.value().find(b => b.value === this.values()['marcaId'])?.web : null) ?? null);
  /** Los locales activos donde se usa: los elegidos o, sin elegir, todos los de la marca. */
  readonly places = computed(() => {
    const v = this.values(); const ids = (v['localIds'] as number[] | null) ?? []; if (v['dondeSeUsa'] === 'linea' || !this.stores.hasValue()) return [];
    return this.stores.value().filter(l => l.padre === v['marcaId'] && !l.inactivo && (!ids.length || ids.includes(l.value)));
  });
  readonly steps = computed(() => toSteps(this.values()['indicaciones']));
  readonly terms = computed(() => this.text('condiciones'));

  /** Una imagen recién elegida todavía es un archivo: se muestra desde la memoria del navegador. */
  private source(id: () => unknown) {
    const url = signal<string | null>(null);
    effect(clean => { const v = id(); if (!(v instanceof File)) { url.set(typeof v === 'string' && v ? v : null); return; } const u = URL.createObjectURL(v); url.set(u); clean(() => URL.revokeObjectURL(u)); });
    return url;
  }
  readonly image = this.source(computed(() => this.values()['imagen']));
  private readonly detailImage = this.source(computed(() => this.values()['imagenDetalle'] || this.values()['imagen']));
  private readonly gallery = signal<{ url: string; alt: string }[]>([]);
  /** La imagen del detalle y, después, las adicionales. */
  readonly photos = computed(() => [{ url: this.detailImage() ?? '', alt: '' }, ...this.gallery()].filter(p => p.url));
  readonly at = signal(0);
  readonly current = computed(() => Math.min(this.at(), Math.max(0, this.photos().length - 1)));
  readonly shown = computed(() => this.photos()[this.current()] ?? { url: '', alt: '' });
  constructor() {
    const list = computed(() => (this.values()['fotos'] as Photo[] | null) ?? []);
    effect(clean => { const out = list().map(p => ({ url: p.src instanceof File ? URL.createObjectURL(p.src) : p.src, alt: p.alt, own: p.src instanceof File })); this.gallery.set(out); clean(() => { for (const p of out) if (p.own) URL.revokeObjectURL(p.url); }); });
  }
}
