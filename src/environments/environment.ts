import type { Environment } from './environment.model';

/** Producción: sin datos simulados. La URL de la API sale de public/config/program.json, no de la compilación. */
export const environment: Environment = { production: true, demo: null };
