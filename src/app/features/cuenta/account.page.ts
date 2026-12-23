import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { DescriptionListComponent } from '@zonacards/ui/description-list';
import { PageHeaderComponent } from '@zonacards/ui/page-header';
import { SessionService } from '../../core/auth/session.service';

@Component({
  selector: 'app-account',
  imports: [DescriptionListComponent, PageHeaderComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mx-auto grid w-full max-w-(--content-narrow) grid-cols-[minmax(0,1fr)] gap-6">
      <zc-page-header title="Mi cuenta" />
      <section class="grid gap-4 rounded-lg border border-border bg-surface p-4 md:p-6" aria-label="Tus datos">
        <zc-description-list [items]="data()" />
        <p class="text-body-sm text-muted">No usas contraseña: al ingresar te enviamos un código a tu correo. Para cambiar tus datos, pídelo a quien administra los usuarios.</p>
      </section>
    </div>`,
})
export class AccountPage {
  private readonly session = inject(SessionService);
  readonly data = computed(() => { const u = this.session.user(); return u ? [{ term: 'Nombre', value: u.nombre }, { term: 'Correo', value: u.correo }, { term: 'Rol', value: u.rol.nombre }] : []; });
}
