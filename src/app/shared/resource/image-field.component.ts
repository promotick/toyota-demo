import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, forwardRef, inject, input, signal, untracked } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { ButtonDirective } from '@zonacards/ui/button';
import { FileUploadComponent, UploadAdded, UploadItem } from '@zonacards/ui/file-upload';
import { IconComponent } from '@zonacards/ui/icon';
import { PROGRAM } from '../../core/config/program-config';
import { RemoteImageComponent } from '../ui/remote-image.component';
import { ImageSpec, fileFit, imageFit, ratioOf, specText, urlSize } from './image-fit';
import { imageKind } from './image-kind';

let seq = 0;

/** Imagen de un formulario. Valor: URL guardada, File nuevo o null. Se revisa el contenido real del archivo, no solo su extensión. */
@Component({
  selector: 'app-image-field',
  imports: [ButtonDirective, FileUploadComponent, IconComponent, RemoteImageComponent],
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => ImageFieldComponent), multi: true }],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-1.5', role: 'group', '[attr.aria-labelledby]': 'labelId', '[attr.aria-describedby]': 'messageId' },
  template: `
    <span [id]="labelId" class="text-body-sm font-medium leading-5">{{ label() }}@if (required()) {<span class="text-danger" aria-hidden="true"> *</span><span class="sr-only"> (obligatorio)</span>}</span>
    @if (src(); as s) {
      <div class="flex min-w-0 flex-wrap items-center gap-3 rounded-md border border-border p-3">
        <app-image class="h-20 shrink-0 rounded-sm" [class.w-32]="!space()" [style.aspect-ratio]="ratio()" [src]="s" [alt]="'Vista previa: ' + label()" />
        <span class="grid min-w-0 flex-1 basis-28 gap-0.5 text-body-sm"><span class="truncate font-medium">{{ fileName() || 'Imagen actual' }}</span><span class="text-caption text-muted">{{ fileName() ? 'Se subirá al guardar' : 'Guardada' }}</span>@if (note()) { <span class="flex items-start gap-1.5 text-caption text-warning" role="status"><zc-icon name="s:danger-triangle" [size]="16" class="shrink-0" />{{ note() }}</span> }</span>
        <button [id]="controlId" type="button" zcButton variant="outline" size="sm" [disabled]="disabled()" [attr.aria-label]="'Cambiar ' + label()" (click)="clear()"><zc-icon name="s:refresh" [size]="16" />Cambiar</button>
      </div>
    } @else {
      <div [id]="controlId" tabindex="-1" class="rounded-md" [attr.aria-invalid]="error() ? true : null">
        <zc-file-upload [label]="'Subir ' + label()" accept=".jpg,.jpeg,.png,.webp" [maxMb]="maxMb" [hint]="uploadHint()" [items]="items()" (itemsChange)="items.set($event)" (added)="pick($event)" />
      </div>
    }
    <p [id]="messageId" class="flex items-start gap-1.5 text-caption leading-5" [class]="message() ? 'min-h-5 text-danger' : src() && help() ? 'min-h-5 text-muted' : '-mt-1.5'" aria-live="polite">
      @if (message()) { <zc-icon name="s:danger-circle" [size]="16" class="mt-0.5 shrink-0" />{{ message() }} } @else if (src() && help()) { {{ help() }} }
    </p>`,
})
export class ImageFieldComponent implements ControlValueAccessor {
  readonly label = input.required<string>();
  readonly hint = input('');
  /** El espacio donde se mostrará: define la vista previa, la ayuda y lo que se acepta. */
  readonly space = input<ImageSpec>();
  readonly ratio = computed(() => { const s = this.space(); return s ? ratioOf(s) : null; });
  readonly help = computed(() => { const s = this.space(); return [s ? specText(s) : '', this.hint()].filter(Boolean).join(' '); });
  /** Sin imagen, formato y medida van juntos dentro del área de carga. */
  readonly uploadHint = computed(() => [`JPG, PNG o WebP de hasta ${this.maxMb} MB.`, this.help()].filter(Boolean).join(' '));
  readonly note = signal('');
  readonly required = input(false);
  readonly error = input<string | null>(null);
  readonly maxMb = inject(PROGRAM).archivos.imagenMaxMb;
  readonly controlId = `app-img-${++seq}`;
  readonly labelId = this.controlId + '-l';
  readonly messageId = this.controlId + '-m';
  readonly items = signal<UploadItem[]>([]);
  readonly disabled = signal(false);
  private readonly value = signal<string | File | null>(null);
  private readonly rejected = signal<string | null>(null);
  private readonly preview = signal<string | null>(null);
  readonly src = computed(() => { const v = this.value(); return typeof v === 'string' ? v || null : this.preview(); });
  readonly fileName = computed(() => { const v = this.value(); return v instanceof File ? v.name : ''; });
  readonly message = computed(() => this.rejected() ?? this.error());
  private onChange: (v: string | File | null) => void = () => {};
  private onTouched: () => void = () => {};

  constructor() {
    effect(onCleanup => {
      const v = this.value();
      if (!(v instanceof File)) { this.preview.set(null); return; }
      const url = URL.createObjectURL(v);
      this.preview.set(url);
      onCleanup(() => URL.revokeObjectURL(url));
    });
    inject(DestroyRef).onDestroy(() => this.items.set([]));
    // La medida puede cambiar con otro campo: lo que ya estaba elegido se revisa otra vez.
    let last: string | undefined;
    effect(() => { const s = this.space(); const before = last; last = s?.proporcion; if (s && before && before !== s.proporcion) void untracked(() => this.recheck(s)); });
  }
  async pick(added: UploadAdded[]) {
    const file = added[0]?.file;
    if (!file) return;
    this.items.set([]);
    if (!(await imageKind(file))) { this.rejected.set('El archivo no es una imagen JPG, PNG o WebP válida.'); return; }
    const fit = await fileFit(this.space(), file);
    if (fit.problem) { this.rejected.set(fit.problem); return; }
    this.rejected.set(null);
    this.commit(file); this.note.set(fit.note ?? '');
  }
  private async recheck(s: ImageSpec) {
    const v = this.value(); this.rejected.set(null); this.note.set(''); if (!v) return;
    const size = typeof v === 'string' ? await urlSize(v) : null; const fit = v instanceof File ? await fileFit(s, v) : size ? imageFit(s, size.w, size.h) : {};
    if (this.value() !== v || this.space() !== s) return;
    if (fit.problem && v instanceof File) { this.commit(null); this.rejected.set(fit.problem); } else this.note.set(fit.problem ?? fit.note ?? '');
  }
  clear() { this.commit(null); }
  private commit(v: File | null) { this.note.set(''); this.value.set(v); this.onChange(v); this.onTouched(); }

  writeValue(v: string | File | null) { this.value.set(v ?? null); }
  registerOnChange(fn: (v: string | File | null) => void) { this.onChange = fn; }
  registerOnTouched(fn: () => void) { this.onTouched = fn; }
  setDisabledState(d: boolean) { this.disabled.set(d); }
}
