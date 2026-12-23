/** Usuarios ficticios de la demo. No existen fuera de los datos simulados y este archivo no entra en la compilación de producción. */
export const DEMO_USERS = [
  { rol: 'Administrador', nombre: 'Alex Rivas', correo: 'admin@example.com' },
  { rol: 'Marketing', nombre: 'Noa Salinas', correo: 'marketing@example.com' },
  { rol: 'Consulta', nombre: 'Cris Paredes', correo: 'consulta@example.com' },
] as const;
/** Ya la invitaron y todavía no ingresa. */
export const DEMO_INVITED = { nombre: 'Dani Quispe', correo: 'dani.quispe@example.com' } as const;
/** Tiene cuenta de Microsoft, pero no es usuario del panel. */
export const DEMO_STRANGER = { nombre: 'Gael Torres', correo: 'gael.torres@example.com' } as const;

/** Códigos de ingreso por correo. `enviado` es falso si ese correo no puede ingresar: la persona ve lo mismo, pero no le llega nada. */
export interface DemoCode { codigo: string; vence: number; reenvio: number; quedan: number; enviado: boolean }
const CODES_KEY = 'demo-codigos';
export function readCodes(storage: Storage): Record<string, DemoCode> { try { return (JSON.parse(storage.getItem(CODES_KEY) ?? '{}') ?? {}) as Record<string, DemoCode>; } catch { return {}; } }
export function writeCodes(storage: Storage, codes: Record<string, DemoCode>) { storage.setItem(CODES_KEY, JSON.stringify(codes)); }
export const codeKey = (correo: unknown) => String(correo ?? '').trim().toLowerCase();
