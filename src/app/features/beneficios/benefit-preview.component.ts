import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { IconComponent } from '@zonacards/ui/icon';
import { OverlayComponent } from '@zonacards/ui/overlay';
import { FormatService } from '../../core/format/format.service';
import { ResourceApi } from '../../shared/resource/resource-api.service';
import { FieldContext } from '../../shared/resource/resource.model';
import { RemoteImageComponent } from '../../shared/ui/remote-image.component';
import { Photo, toSteps } from '../../shared/resource/rich-text';
import { offerLabel, savings } from './oferta';

/**
 * Cómo verá el participante lo que se está escribiendo: la tarjeta del catálogo y el beneficio abierto, con los textos de la webview.
 * Imita otra aplicación, siempre clara y con el color del programa: por eso no usa los colores del panel ni cambia con el tema oscuro.
 */
@Component({
  selector: 'app-benefit-preview',
  imports: [IconComponent, OverlayComponent, RemoteImageComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <zc-drawer title="Vista previa" subtitle="Aproximada, con lo que llevas escrito" [open]="open()" (openChange)="$event ? null : close()">
      <div class="grid grid-cols-[minmax(0,1fr)] gap-6">
        <section class="grid grid-cols-[minmax(0,1fr)] gap-2" aria-label="En el catálogo">
          <h3 class="text-body-sm font-medium text-muted">En el catálogo</h3>
          <div class="w-60 max-w-full overflow-hidden rounded-lg border border-border bg-[#fff] text-[#1a1a1a]" data-preview="card">
            <div class="relative">
              <app-image class="aspect-[8/5] w-full" [src]="image()" />
              @if (label(); as l) { <span class="absolute top-3 right-3 rounded-full px-3 py-1 text-caption font-semibold" [style.background]="tint()">{{ l }}</span> }
              @if (channel(); as c) { <span class="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-[#000]/75 px-2.5 py-1 text-caption font-medium text-[#fff]"><zc-icon [name]="c.icon" [size]="16" />{{ c.short }}</span> }
            </div>
            <div class="grid gap-1 p-4">
              <p class="truncate text-body-sm font-semibold">{{ title() }}</p>
              @if (subtitle(); as s) { <p class="truncate text-caption text-[#5c5c5c]">{{ s }}</p> }
              @if (price(); as p) { <p class="flex flex-wrap items-baseline gap-x-2"><span class="font-bold" [style.color]="color()">{{ p.now }}</span>@if (p.before) { <s class="text-caption text-[#6b6b6b]">{{ p.before }}</s> }</p> }
              @if (stock()?.low) { <p class="text-caption font-semibold" [style.color]="color()">{{ stock()!.text }}</p> }
            </div>
          </div>
        </section>
        <section class="grid grid-cols-[minmax(0,1fr)] gap-2" aria-label="Al abrirlo">
          <h3 class="text-body-sm font-medium text-muted">Al abrirlo</h3>
          <div class="w-90 max-w-full overflow-hidden rounded-lg border border-border bg-[#fff] text-[#1a1a1a]" data-preview="detail">
            <div class="relative">
              <app-image class="aspect-[4/3] w-full" [src]="shown().url" [alt]="shown().alt" />
              @if (label(); as l) { <span class="absolute top-3 right-3 rounded-full px-3 py-1 text-body-sm font-semibold" [style.background]="tint()">{{ l }}</span> }
              @if (channel(); as c) { <span class="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-[#000]/75 px-2.5 py-1 text-caption font-medium text-[#fff]"><zc-icon [name]="c.icon" [size]="16" />{{ c.long }}</span> }
            </div>
            @if (photos().length > 1) {
              <div class="flex gap-2 overflow-x-auto px-4 pt-3" role="group" aria-label="Fotos">
                @for (p of photos(); track $index) { <button type="button" class="shrink-0 cursor-pointer overflow-hidden rounded-sm border-2" [style.border-color]="$index === current() ? color() : 'transparent'" [attr.aria-pressed]="$index === current()" [attr.aria-label]="'Foto ' + ($index + 1) + (p.alt ? ': ' + p.alt : '')" (click)="at.set($index)"><app-image class="block h-12 w-16" [src]="p.url" /></button> }
              </div>
            }
            <div class="grid grid-cols-[minmax(0,1fr)] gap-3 p-4">
              <div class="grid gap-1"><p class="break-words text-title-md font-bold">{{ title() }}</p>@if (subtitle(); as s) { <p class="break-words text-body-sm text-[#5c5c5c]">{{ s }}</p> }</div>
              @if (price(); as p) {
                <p class="flex flex-wrap items-center gap-x-2 gap-y-1"><span class="text-title-lg font-bold" [style.color]="color()">{{ p.now }}</span>@if (p.before) { <s class="text-[#6b6b6b]">{{ p.before }}</s> }
                  @if (saved(); as n) { <span class="rounded-full px-2.5 py-0.5 text-caption font-semibold text-[#fff]" [style.background]="color()">-{{ n }}%</span> }</p>
              }
              @if (until() || stock()) {
                <p class="flex flex-wrap items-center gap-x-2 text-caption text-[#5c5c5c]">@if (until(); as u) { <span>Válido hasta {{ u }}</span> }@if (until() && stock()) { <span aria-hidden="true">•</span> }@if (stock(); as k) { <span [class.font-semibold]="k.low" [style.color]="k.low ? color() : null">{{ k.text }}</span> }</p>
              }
              @if (channel()) { <p class="grid min-h-14 place-items-center rounded-md font-bold" [style.background]="tint()">Usar beneficio</p> }
              @if (web()) { <p class="flex items-center justify-center gap-1 text-body-sm" [style.color]="color()">Visitar página web<zc-icon name="s:link" [size]="16" /></p> }
              @if (steps().length) {
                <details open class="border-t border-[#e5e5e5] pt-3"><summary class="min-h-6 cursor-pointer text-body-sm font-semibold">¿Cómo usar mi beneficio?</summary>
                  <ol class="m-0 mt-3 grid list-none grid-cols-[minmax(0,1fr)] gap-3 p-0">@for (s of steps(); track $index) { <li class="flex min-w-0 gap-3 text-body-sm text-[#5c5c5c]"><span class="num grid size-6 shrink-0 place-items-center rounded-full text-caption font-bold text-[#fff]" [style.background]="color()">{{ $index + 1 }}</span><span class="min-w-0 pt-0.5 break-words">{{ s }}</span></li> }</ol></details>
              }
              @if (terms(); as t) { <details class="border-t border-[#e5e5e5] pt-3"><summary class="min-h-6 cursor-pointer text-body-sm font-semibold">Términos y condiciones</summary><p class="mt-2 break-words whitespace-pre-line text-body-sm text-[#5c5c5c]">{{ t }}</p></details> }
            </div>
          </div>
        </section>
      </div>
    </zc-drawer>`,
})
export class BenefitPreviewComponent {
  private readonly fmt = inject(FormatService);
  private readonly brands = inject(ResourceApi).lookup(() => 'marcas');
  readonly values = input.required<Record<string, unknown>>();
  readonly context = input.required<FieldContext>();
  readonly done = input.required<() => void>();
  readonly open = signal(true);
  close() { this.open.set(false); this.done()(); }

  private text(id: string) { return String(this.values()[id] ?? '').trim(); }
  private amount(id: string) { const x = this.values()[id]; return x === null || x === undefined || x === '' ? null : Number(x); }
  readonly color = computed(() => String(this.context().iniciales['color'] ?? '#1a1a1a'));
  readonly tint = computed(() => `color-mix(in srgb, ${this.color()} 12%, #fff)`);
  readonly title = computed(() => this.text('titulo') || 'Título del beneficio');
  readonly subtitle = computed(() => this.text('subtitulo'));
  readonly label = computed(() => offerLabel(this.values(), this.context().iniciales['etiquetaDescuento'], this.context().money));
  readonly saved = computed(() => savings(this.values()));
  readonly price = computed(() => {
    const regular = this.amount('precioRegular'); const sale = this.values()['tipoBeneficio'] === 'regalo' ? 0 : this.amount('precioDescuento'); const money = this.context().money;
    if (sale === 0) return { now: 'GRATIS', before: '' };
    if (!regular) return null;
    return sale === null ? { now: money(regular), before: '' } : { now: money(sale), before: sale < regular ? money(regular) : '' };
  });
  /** Sin canje no hay dónde usarlo: no se muestran ni el lugar ni el botón. */
  readonly channel = computed(() => {
    const tipo = this.values()['tipoCanje']; if (this.values()['canjeable'] !== true || !tipo) return null;
    return tipo === 'web' ? { icon: 's:global' as const, short: 'Online', long: 'Canjeo online' } : { icon: 's:shop-2' as const, short: 'En tienda', long: 'Canjeo en tienda' };
  });
  readonly until = computed(() => { const d = this.text('finCampania'); return d ? this.fmt.date(d) : ''; });
  readonly stock = computed(() => {
    const n = this.amount('stock'); if (this.values()['ilimitado'] === true || !n) return null;
    const low = n <= Number(this.context().iniciales['stockBajo'] ?? 0); return { low, text: low ? (n === 1 ? '¡Queda 1!' : `¡Quedan ${this.fmt.number(n)}!`) : `Stock: ${this.fmt.number(n)} uds.` };
  });
  readonly web = computed(() => (this.brands.hasValue() ? this.brands.value().find(b => b.value === this.values()['marcaId'])?.web : null) ?? null);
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
