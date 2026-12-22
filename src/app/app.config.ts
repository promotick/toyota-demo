import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { ApplicationConfig, Injectable, inject, isDevMode, provideAppInitializer, provideBrowserGlobalErrorListeners } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterStateSnapshot, TitleStrategy, provideRouter, withComponentInputBinding, withInMemoryScrolling } from '@angular/router';
import { TranslocoService, provideTransloco } from '@jsverse/transloco';
import { ZcTranslocoLoader } from '@zonacards/ui/core';
import { firstValueFrom } from 'rxjs';
import { routes } from './app.routes';
import { PROGRAM, ProgramConfig } from './core/config/program-config';
import { apiInterceptor, errorInterceptor } from './core/http/interceptors';

/** «Beneficios · Toyota Beneficios» */
@Injectable()
class ProgramTitleStrategy extends TitleStrategy {
  private readonly title = inject(Title);
  private readonly program = inject(PROGRAM);
  updateTitle(s: RouterStateSnapshot) {
    const t = this.buildTitle(s);
    this.title.setTitle(t ? `${t} · ${this.program.nombre}` : this.program.nombre);
  }
}

export const appConfig = (program: ProgramConfig): ApplicationConfig => ({
  providers: [
    { provide: PROGRAM, useValue: program },
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withComponentInputBinding(), withInMemoryScrolling({ scrollPositionRestoration: 'enabled' })),
    { provide: TitleStrategy, useClass: ProgramTitleStrategy },
    provideHttpClient(withInterceptors([apiInterceptor, errorInterceptor])),
    provideTransloco({ config: { availableLangs: ['es'], defaultLang: 'es', fallbackLang: 'es', prodMode: !isDevMode() }, loader: ZcTranslocoLoader }),
    // Los textos del sistema de diseño se cargan antes del primer dibujo: nunca se ven claves.
    provideAppInitializer(() => firstValueFrom(inject(TranslocoService).load('es')).catch(() => undefined)),
  ],
});
