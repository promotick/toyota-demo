import { bypass, delay, http } from 'msw';
import { setupWorker } from 'msw/browser';
import { ProgramConfig } from '../core/config/program-config';
import { DemoDb } from './db';
import { DemoServer } from './server';

/** Conecta el servidor simulado a la red del navegador. ?escenario=vacio|error|lento permite ver los estados de las pantallas. */
export async function startMocks(program: ProgramConfig): Promise<void> {
  const token = /(?:^|; )XSRF-TOKEN=([^;]+)/.exec(document.cookie)?.[1] ?? crypto.randomUUID();
  document.cookie = `XSRF-TOKEN=${token}; path=/; samesite=strict`;
  const scenario = () => new URLSearchParams(location.search).get('escenario');
  const server = new DemoServer(program, new DemoDb(program.region.zonaHoraria, sessionStorage), sessionStorage, () => token, scenario);
  const worker = setupWorker(http.all(`*${program.api.base}/*`, async ({ request }) => {
    const u = new URL(request.url);
    if (u.origin !== location.origin || !u.pathname.startsWith(program.api.base + '/')) return fetch(bypass(request));
    await delay(scenario() === 'lento' ? 3000 : 180);
    return (await server.handle(request)) as never;
  }));
  await worker.start({ onUnhandledRequest: 'bypass', quiet: true, serviceWorker: { url: new URL('mockServiceWorker.js', document.baseURI).href } });
}
