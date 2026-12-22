import { BulkColumn, BulkValues } from '@zonacards/ui/core';
import { IconName } from '@zonacards/ui/icon';

/** Fila de cualquier recurso. El motor es genérico: las claves las define cada recurso en sus columnas y campos. */
export type Row = Record<string, unknown> & { id: number };

/** Listas de referencia: GET {api}/opciones/{nombre}. */
export type LookupName = 'catalogos' | 'categorias' | 'marcas' | 'localizaciones' | 'roles' | 'beneficios';
export interface LookupOption { value: number; label: string }

export interface ColumnDef {
  id: string;
  header: string;
  type?: 'text' | 'number' | 'money' | 'percent' | 'date' | 'datetime' | 'boolean' | 'image' | 'link' | 'list' | 'note';
  sortable?: boolean;
  /** Oculta de entrada; se muestra desde «Columnas». */
  hidden?: boolean;
  /** Texto cuando no hay dato, p. ej. «Ilimitado». Por defecto, una raya. */
  empty?: string;
  /** Módulo del que depende el dato: si el programa no lo usa, la columna desaparece. */
  module?: string;
}

export interface FilterDef {
  id: string;
  label: string;
  type: 'select' | 'daterange';
  options?: readonly { value: string; label: string }[];
  lookup?: LookupName;
  /** Campo que filtra, si no se llama igual que el filtro. */
  field?: string;
  /** Periodo por defecto en meses hacia atrás (reportes). */
  defaultMonths?: number;
  module?: string;
}

export type FieldType =
  | 'text' | 'textarea' | 'email' | 'url' | 'integer' | 'decimal' | 'money' | 'percent' | 'select' | 'multiselect' | 'switch' | 'date' | 'datetime' | 'image' | 'permissions';

export interface FieldDef {
  id: string;
  label: string;
  type: FieldType;
  required?: boolean;
  hint?: string;
  maxLength?: number;
  min?: number;
  max?: number;
  pattern?: { regex: RegExp; message: string };
  options?: readonly { value: string; label: string }[];
  lookup?: LookupName;
  initial?: unknown;
  /** El campo existe solo si se cumple: oculto no valida ni se envía. */
  showIf?: (v: Record<string, unknown>) => boolean;
  /** Ocupa las dos columnas. */
  wide?: boolean;
  /** Solo lectura al editar (identificadores). */
  lockedOnEdit?: boolean;
  module?: string;
}

/** `step`: al registrar, las secciones con el mismo paso se muestran juntas y se avanza paso a paso. Al editar se ve todo en una página. */
export interface FormSection { title: string; description?: string; step?: string; fields: readonly FieldDef[] }

export interface FormRule {
  field: string;
  message: string;
  valid: (v: Record<string, unknown>) => boolean;
}

export interface FormDef {
  /** Formulario largo o ancho: página propia. Sin esto se abre sobre el listado: en el panel lateral o, con un solo campo, en un modal. */
  page?: boolean;
  sections: readonly FormSection[];
  rules?: readonly FormRule[];
}

/** `decimal` se valida como texto en el motor de Excel y como número en la API. */
export type ImportColumn = BulkColumn & { decimal?: boolean; lookup?: LookupName };

export interface ImportDef {
  template: string;
  columns: readonly ImportColumn[];
  keyOf?: (v: BulkValues) => string;
  /** Listas de IDs que ayudan a llenar el Excel. */
  guides?: readonly { label: string; lookup: LookupName }[];
}

export interface ResourceEndpoints {
  list: string;
  detail: (id: number) => string;
  save: string;
  toggle: string;
  history: (id: number) => string;
  activity: (id: number) => string;
  images: string;
  exportXlsx: string;
  importXlsx: string;
  importErrors: string;
}

export interface RowDownload { id: string; label: string; path: (row: Row) => string; when?: (row: Row) => boolean }

/**
 * Tarjeta de un registro (siempre en móvil). De arriba abajo: quién es, cómo está, sus datos y un pie.
 * El ID no va aquí: está en el detalle y en la tabla. Los datos van de a dos; uno suelto va en `meta` o en el pie.
 */
export interface CardDef {
  title: string;
  /** Columna que completa el nombre, p. ej. el apellido. */
  titleExtra?: string;
  subtitle?: string;
  /** Columna que distingue registros con el mismo nombre, p. ej. la marca de un local. Se suma donde el nombre va solo: ficha, confirmaciones y avisos. */
  qualifier?: string;
  /** Foto a todo el ancho. */
  image?: string;
  /** Imagen pequeña junto al título (logos). Sin imagen se ve el ícono del módulo. */
  thumb?: string;
  /** Dato corto junto al estado, p. ej. «Orden 1». `metaLabel` cambia su etiqueta; vacía, la quita. */
  meta?: string;
  metaLabel?: string;
  fields: readonly string[];
  /** Una línea al pie: enlace, etiquetas (tipo `list`) o un dato con su etiqueta. `empty` lo reemplaza cuando no hay. */
  footer?: { field: string; /** Columna que lo completa: mes y año. */ extra?: string; label?: string; empty: string };
}

/** Cifra sobre todo el resultado filtrado, no solo la página. La calcula el servidor y llega en `totales[id]`; si no llega, no se muestra. */
export interface TotalDef { id: string; label: string; op: 'count' | 'sum' | 'distinct'; /** Columna que suma o de la que cuenta valores distintos. */ field?: string; format?: 'money' }

/**
 * Ficha de un registro. `groups` ordena sus datos de lo más a lo menos importante; sin grupos se listan todas las columnas.
 * `extra` son datos que no están en el listado: se piden con el registro completo. `activity` agrega la pestaña de visitas y canjes.
 */
export interface DetailDef { groups: readonly { title: string; fields: readonly string[] }[]; extra?: readonly ColumnDef[]; activity?: boolean }

export interface ResourceDef {
  /** id del módulo (core/access/modules.ts): da la ruta, el prefijo de la API y los permisos. */
  module: string;
  titulo: string;
  /** En minúsculas: «marca». */
  singular: string;
  /** En minúsculas: «marcas». */
  plural: string;
  /** Con su género: «Nueva marca». */
  nuevo?: string;
  icon: IconName;
  columns: readonly ColumnDef[];
  card: CardDef;
  view: 'cards' | 'table';
  /** `global`: campos que usa la búsqueda global, si son menos. Un cupón se busca por código: por su beneficio, taparía al propio beneficio. */
  search: { placeholder: string; fields: readonly string[]; global?: readonly string[] };
  filters?: readonly FilterDef[];
  totals?: readonly TotalDef[];
  sort: { id: string; desc: boolean };
  detail?: DetailDef;
  /** Tiene estado activo o inactivo con interruptor. */
  toggle?: boolean;
  form?: FormDef;
  importer?: ImportDef;
  downloads?: readonly RowDownload[];
  endpoints?: Partial<ResourceEndpoints>;
}

export interface ResourceQuery {
  q: string;
  filters: Record<string, string>;
  sort: string;
  desc: boolean;
  page: number;
  size: number;
}

/** Contrato de paginación de DataTables, el mismo del Admin anterior. */
export interface ListResponse { data: Row[]; recordsTotal: number; recordsFiltered: number; totales?: Record<string, number> }

export type ChangeAction = 'crear' | 'importar' | 'editar' | 'activar' | 'desactivar';
/** Un dato que cambió. Los de listas de referencia llegan con su nombre, no con su ID. */
export interface FieldChange { campo: string; antes: unknown; despues: unknown }
export interface ChangeEntry { id: number; fecha: string; usuario: string; accion: ChangeAction; cambios: FieldChange[] }

export interface ActivityItem { tipo: 'visita' | 'canje'; fecha: string; detalle: string }
export interface ActivitySummary { desde: string; visitas: number; canjes: number; descuento: number; recientes: ActivityItem[] }

export interface ImportRowError { fila: number; columna: string; mensaje: string }
/** `guardado` es false solo cuando fue una revisión (`validar=1`). */
export interface ImportSummary { total: number; correctos: number; conError: number; errores: ImportRowError[]; guardado: boolean }
