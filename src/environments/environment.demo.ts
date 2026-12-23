import type { Environment } from './environment.model';

/** Desarrollo y demo: la API se responde dentro del navegador. Este archivo es el único que enlaza src/app/mocks. */
export const environment: Environment = {
  production: false,
  demo: {
    start: async program => (await import('../app/mocks/browser')).startMocks(program),
    login: async () => (await import('../app/mocks/demo-login.component')).DemoLoginComponent,
    microsoft: async () => (await import('../app/mocks/demo-microsoft.component')).DemoMicrosoftComponent,
  },
};
