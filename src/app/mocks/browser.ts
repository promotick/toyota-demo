import { ProgramConfig } from '../core/config/program-config';
import { DemoDb } from './db';
import { DemoServer } from './server';

const wait = (ms: number, signal: AbortSignal) => new Promise<void>((ok, stop) => {
  signal.throwIfAborted();
  const t = setTimeout(ok, ms);
  signal.addEventListener('abort', () => { clearTimeout(t); stop(signal.reason); }, { once: true });
});

/**
 * Responde la API dentro de la propia página: las llamadas a api.base van al servidor simulado y el resto, a la red.
 * No usa Service Worker a propósito: el navegador lo apaga en reposo y al volver perdía la pestaña y las llamadas daban 404.
 * ?escenario=vacio|error|lento permite ver los estados de las pantallas.
 */
export async function startMocks(program: ProgramConfig): Promise<void> {
  // Quita el Service Worker que dejaron las versiones anteriores de la demo.
  for (const r of (await navigator.serviceWorker?.getRegistrations().catch(() => [])) ?? []) if (r.active?.scriptURL.endsWith('/mockServiceWorker.js')) void r.unregister();

  const token = /(?:^|; )XSRF-TOKEN=([^;]+)/.exec(document.cookie)?.[1] ?? crypto.randomUUID();
  document.cookie = `XSRF-TOKEN=${token}; path=/; samesite=strict`;
  const scenario = () => new URLSearchParams(location.search).get('escenario');
  const server = new DemoServer(program, new DemoDb(program.region.zonaHoraria, sessionStorage, program.id === 'toyota' ? undefined : { programa: program.nombre, cliente: program.cliente }), sessionStorage, () => token, scenario);
  const api = new URL(program.api.base + '/', document.baseURI).href;
  const network = globalThis.fetch.bind(globalThis);
  globalThis.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input, document.baseURI).href;
    if (!url.startsWith(api)) return network(input, init);
    const request = new Request(input instanceof Request ? input : url, init);
    await wait(scenario() === 'lento' ? 3000 : 180, request.signal);
    return server.handle(request);
  };
}
