import { bootstrapApplication } from '@angular/platform-browser';
import { App } from './app/app';
import { appConfig } from './app/app.config';
import { ProgramConfig, loadProgramConfig } from './app/core/config/program-config';
import { environment } from './environments/environment';

function applyBrand(p: ProgramConfig): void {
  if (p.marca) document.documentElement.dataset['brand'] = p.marca;
  document.querySelector<HTMLLinkElement>('link[rel="icon"]')?.setAttribute('href', p.favicon);
  document.title = p.nombre;
}

/** Orden de arranque: configuración del programa, API simulada (solo demo) y la aplicación. */
async function start(): Promise<void> {
  const program = await loadProgramConfig(!!environment.demo);
  applyBrand(program);
  await environment.demo?.start(program);
  await bootstrapApplication(App, appConfig(program));
}

start().catch((e: unknown) => {
  console.error(e);
  const root = document.querySelector('app-root');
  if (root) root.innerHTML = '<main style="max-width:32rem;margin:20vh auto;padding:1rem;font-family:sans-serif"><h1>No se pudo iniciar</h1><p>Recarga la página. Si continúa, avisa a soporte: la configuración del sitio no está disponible.</p></main>';
});
