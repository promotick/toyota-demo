import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { IconComponent } from '@zonacards/ui/icon';
import { FormatService } from '../../core/format/format.service';
import { FieldContext } from '../../shared/resource/resource.model';
import { RemoteImageComponent } from '../../shared/ui/remote-image.component';
import { offerLabel } from './oferta';
import { webChannel, webPrice, webStock, webTint } from './webview';

/** La tarjeta de un beneficio tal como sale en el catálogo de la webview, con sus medidas. Siempre clara: imita otra aplicación. */
@Component({
  selector: 'app-webview-card',
  imports: [IconComponent, RemoteImageComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block min-w-0 overflow-hidden rounded-[16px] border border-[#e6e6e6] bg-[#fff] text-[#1a1a1a]' },
  template: `
    <div class="relative bg-[#eef2ef]">
      <app-image class="aspect-[16/10] w-full" [class.grayscale]="locked()" [class.opacity-60]="locked()" [src]="image()" />
      @if (locked()) { <span class="absolute inset-0 grid place-items-center"><span class="grid size-10 place-items-center rounded-full bg-[#000]/75 text-[#fff]"><zc-icon name="s:lock-keyhole-minimalistic" [size]="20" /></span></span> }
      @else {
        @if (label(); as l) { <span class="absolute top-2 right-2 rounded-[4px] rounded-tl-[10px] rounded-br-[10px] px-2.5 py-1 text-[11px] leading-none font-semibold whitespace-nowrap" [style.background]="tint()">{{ l }}</span> }
        @if (channel(); as c) { <span class="absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-full bg-[#1a1a1a]/75 px-2 py-0.5 text-[10px] font-medium text-[#fff] [&_svg]:size-3"><zc-icon [name]="c.icon" [size]="16" class="size-3!" />{{ c.short }}</span> }
      }
    </div>
    <div class="p-3">
      <p class="mb-0.5 truncate text-[14px] leading-5 font-semibold">{{ title() }}</p>
      @if (locked()) { <p class="truncate text-[12px] leading-4 text-[#5c5c5c]">Solo para {{ values()['catalogo'] }}</p> }
      @else {
        @if (subtitle(); as s) { <p class="mb-2 truncate text-[12px] leading-4 text-[#5c5c5c]">{{ s }}</p> }
        @if (price(); as p) { <p class="flex flex-wrap items-baseline gap-x-1.5"><span class="text-[16px] leading-6 font-bold" [style.color]="color()">{{ p.now }}</span>@if (p.before) { <s class="text-[12px] text-[#6b6b6b]">{{ p.before }}</s> }</p> }
        @if (stock()?.low) { <p class="text-[12px] leading-4 font-semibold" [style.color]="color()">{{ stock()!.text }}</p> }
      }
    </div>`,
})
export class WebviewCardComponent {
  private readonly fmt = inject(FormatService);
  readonly values = input.required<Record<string, unknown>>();
  readonly context = input.required<FieldContext>();
  readonly image = input<string | null>(null);
  readonly color = input.required<string>();
  /** De otro segmento: se ve, pero no se puede usar. */
  readonly locked = input(false);
  readonly tint = computed(() => webTint(this.color()));
  readonly title = computed(() => String(this.values()['titulo'] ?? '').trim() || 'Título del beneficio');
  readonly subtitle = computed(() => String(this.values()['subtitulo'] ?? '').trim());
  readonly label = computed(() => offerLabel(this.values(), this.context().iniciales['etiquetaDescuento'], this.context().money));
  readonly channel = computed(() => webChannel(this.values()));
  readonly price = computed(() => webPrice(this.values(), this.context().money));
  readonly stock = computed(() => webStock(this.values(), this.context().iniciales, n => this.fmt.number(n)));
}
