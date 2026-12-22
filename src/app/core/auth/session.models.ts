import { Action } from '../access/modules';

export type Permissions = Record<string, Action[]>;

export interface MenuGroup { modulo: string; opciones: { id: string; nombre: string }[] }

export interface Session {
  usuario: { id: number; nombre: string; correo: string; rol: { id: number; nombre: string } };
  permisos: Permissions;
  menu: MenuGroup[];
  /** Vigencia que queda, en segundos. La renueva cada llamada al servidor. */
  expiraEn: number;
}
