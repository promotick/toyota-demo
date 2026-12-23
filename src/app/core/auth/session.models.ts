import { Action } from '../access/modules';

export type Permissions = Record<string, Action[]>;

export interface MenuGroup { modulo: string; opciones: { id: string; nombre: string }[] }

export interface Session {
  usuario: { id: number; nombre: string; correo: string; rol: { id: number; nombre: string } };
  permisos: Permissions;
  menu: MenuGroup[];
  /** Valores de la configuración del programa con los que empiezan los formularios nuevos (`initialFrom`). */
  iniciales?: Record<string, unknown>;
  /** Vigencia que queda, en segundos. La renueva cada llamada al servidor. */
  expiraEn: number;
}

/** Segundos que vale el código y los que faltan para poder pedir otro. */
export interface CodeSent { venceEn: number; reenvioEn: number }
