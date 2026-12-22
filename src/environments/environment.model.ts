import type { ProgramConfig } from '../app/core/config/program-config';

/** Lo que solo existe en la demo. En producción es null y nada de src/app/mocks entra en la compilación. */
export interface DemoKit {
  start(program: ProgramConfig): Promise<void>;
  users(): Promise<readonly { rol: string; correo: string; clave: string }[]>;
}
export interface Environment { production: boolean; demo: DemoKit | null }
