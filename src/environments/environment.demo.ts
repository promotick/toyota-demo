import type { Environment } from './environment.model';

/** Desarrollo y demo: MSW responde la API dentro del navegador. Este archivo es el único que enlaza src/app/mocks. */
export const environment: Environment = {
  production: false,
  demo: {
    start: async program => (await import('../app/mocks/browser')).startMocks(program),
    users: async () => (await import('../app/mocks/demo-users')).DEMO_USERS,
  },
};
