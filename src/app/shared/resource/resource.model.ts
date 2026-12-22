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
  type?: 'text' | 'number' | 'money' | 'percent' | 'date' | 'datetime' | 'boolean' | 'image' | 'link' | 'list';
  sortable?: boolean;
  /** Oculta de entrada; se muestra desde «Columnas». */
  hidden?: boolean;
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

export interface FormSection { title: string; description?: string; fields: readonly FieldDef[] }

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
  search: { placeholder: string; fields: readonly string[] };
  filters?: readonly FilterDef[];
  sort: { id: string; desc: boolean };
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
export interface ListResponse { data: Row[]; recordsTotal: number; recordsFiltered: number }

export interface ImportRowError { fila: number; columna: string; mensaje: string }
/** `guardado` es false solo cuando fue una revisión (`validar=1`). */
export interface ImportSummary { total: number; correctos: number; conError: number; errores: ImportRowError[]; guardado: boolean }
