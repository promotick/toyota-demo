import { ImageSpec } from './image-fit';
import { Type } from '@angular/core';
import type { ProgramConfig } from '../../core/config/program-config';
import { BulkColumn, BulkValues } from '@zonacards/ui/core';
import { IconName } from '@zonacards/ui/icon';

/** Fila de cualquier recurso. El motor es genérico: las claves las define cada recurso en sus columnas y campos. */
export type Row = Record<string, unknown> & { id: number };

/** Listas de referencia: GET {api}/opciones/{nombre}. */
export type LookupName = 'lotes-reutilizables' | 'lotes-un-solo-uso' | 'catalogos' | 'categorias' | 'marcas' | 'localizaciones' | 'roles' | 'beneficios' | 'locales' | 'distritos' | 'eventos';
/** `padre`: el registro del que depende la opción, p. ej. la marca de un local. */
export interface LookupOption { value: number; label: string; padre?: number; /** Página web, en marcas. */ web?: string | null; /** Departamento, en locales. */ grupo?: string; /** En locales. */ direccion?: string; /** Desactivado: se puede elegir, pero no cuenta. */ inactivo?: boolean }

/**
 * Celda de tabla que junta varias columnas: `image` a la izquierda, `join` en la misma línea y `below` debajo, en gris.
 * Las columnas juntadas dejan de verse sueltas: su casilla en «Columnas» las muestra u oculta dentro de la celda. El Excel conserva cada dato en la suya.
 */
export interface CellDef { header?: string; image?: string; join?: readonly string[]; separator?: string; below?: readonly string[] }

export interface ColumnDef {
  id: string;
  header: string;
  type?: 'text' | 'number' | 'money' | 'percent' | 'date' | 'datetime' | 'boolean' | 'image' | 'link' | 'list' | 'note' | 'state' | 'phone' | 'map'
    /** Texto con formato, pasos numerados y fotos `{src, alt}`. */
    | 'html' | 'steps' | 'photos';
  /** En `state`: cómo se muestra cada valor. */
  states?: Record<string, { label: string; tone: 'neutral' | 'info' | 'success' | 'warning' | 'danger'; icon: IconName }>;
  sortable?: boolean;
  /** Oculta de entrada; se muestra desde «Columnas». */
  hidden?: boolean;
  /** Texto cuando no hay dato, p. ej. «Ilimitado». Por defecto, una raya. */
  empty?: string;
  /** Módulo del que depende el dato: si el programa no lo usa, la columna desaparece. */
  module?: string;
  /** Regla del programa de la que depende. */ rule?: keyof ProgramConfig['reglas'];
  cell?: CellDef;
  /** Texto largo: en tablas y tarjetas ocupa hasta dos líneas en vez de cortarse en una. */
  wide?: boolean;
  /** Vacío quiere decir que no aplica a este registro: en la ficha no se muestra. */
  optional?: boolean;
  /** Solo en pantalla: el Excel no la lleva. */
  screenOnly?: boolean;
  /** El dato es el nombre de un registro de otro módulo: enlaza a su ficha. `id` es el campo de la fila con su ID (o sus ID, en listas). */
  ref?: { module: string; id: string };
  /** El dato cuenta registros de otro módulo: enlaza a su listado, filtrado por este registro. */
  count?: { module: string; filter: string };
}

/**
 * Registros de otro módulo ligados a este. `filter` es el filtro de ese listado que recibe el ID de la fila, o el campo `from`.
 * `months` acota los reportes a los últimos meses. `show` cambia lo que se lee de cada uno; `link` lo enlaza a otro módulo.
 */
export interface RelatedDef {
  module: string;
  filter: string;
  from?: string;
  title?: string;
  months?: number;
  /** Si no se cumple, ese registro no lleva este grupo. */
  when?: (r: Row) => boolean;
  show?: { title?: string; detail?: string; date?: string; link?: { module: string; id: string } };
}

/**
 * Registros activos de otro módulo que dependen de este: se avisa al desactivarlo y se ofrece desactivarlos también.
 * `hides`: dejan de mostrarse mientras este siga inactivo, sin cambiar de estado; al reactivarlo vuelven solos.
 */
export interface DependentDef { module: string; filter: string; hides?: boolean }
/** Retirar registros para siempre, con un motivo. Pide la acción «anular». `when` dice cuáles se pueden; el servidor aplica la misma regla. */
export interface CancelDef { /** Registros que entraron en un mismo Excel: se anulan juntos. `field`, su id; `name`, cómo se llama; `across`, el dato que dice de cuántos `acrossName` son. */ batch?: { field: string; name: string; across: string; acrossName: string; note: string }; when: (r: Row) => boolean; /** Por qué no se pudo. */ reason: string; /** Qué implica, antes de confirmar. */ note: string }
/** Aviso al inicio de la ficha. */
/** Cómo se ve el estado de un registro. */
export interface StatusLook { tone: 'neutral' | 'success' | 'warning' | 'info'; icon: IconName; text: string }
export interface NoticeDef { tone: 'warning' | 'info'; title: string; when: (r: Row) => boolean; text: (r: Row) => string; /** Se resuelve activando otro registro. */ activate?: ActivateDef }
/** `id` y `name`: datos de la fila con ese registro. `effect`: qué pasa al activarlo. `denied`: qué hacer sin permiso. */
export interface ActivateDef { module: string; id: string; name: string; label: string; effect: string; denied: string }
/** `anulables`: los que siguen disponibles. `grupos`: de cuántos `across` son. */
export interface BatchResult { total: number; anulables: number; grupos: number; anulado: boolean }
export interface Impact { modulo: string; total: number }

export interface FilterDef {
  id: string;
  label: string;
  /** `record`: sin control a la vista; llega por un enlace desde el registro relacionado y se ve como etiqueta. */
  type: 'select' | 'daterange' | 'record';
  /** En `record`: campos del registro de `module` que forman su nombre. */
  name?: readonly string[];
  /** Una opción con `module` desaparece si el programa no usa ese módulo. */
  options?: readonly { value: string; label: string; module?: string }[];
  lookup?: LookupName;
  /** Campo que filtra, si no se llama igual que el filtro. */
  field?: string;
  /** Periodo por defecto en meses hacia atrás (reportes). */
  defaultMonths?: number;
  module?: string;
}

export type FieldType =
  /** `choice`: 2 o 3 opciones fijas, todas a la vista y con su explicación. */
  | 'choice' | 'text' | 'textarea' | 'email' | 'url' | 'integer' | 'decimal' | 'money' | 'percent' | 'select' | 'multiselect' | 'switch' | 'date' | 'datetime' | 'image' | 'permissions'
  /** `phone`: «+51987654321». `ubigeo`: código INEI del distrito. `location`: {lat, lng}. */
  | 'phone' | 'ubigeo' | 'location'
  /** «#EB0A1E», que se lea con texto blanco encima. */
  | 'color'
  /** `richtext`: HTML con pocas etiquetas; `maxLength` cuenta solo el texto. `steps`: lista de textos; `max` limita los pasos y `maxLength`, cada uno. `gallery`: fotos con su descripción. */
  | 'richtext' | 'steps' | 'gallery'
  /** `{segmentos, vines, participantes}`: a quiénes se invita. */
  | 'guests';

/** Lo que una nota puede usar además de los valores del formulario. */
/** `row`: el registro que se edita; en un alta, `null`. */
export interface FieldContext { row?: Row | null; iniciales: Record<string, unknown>; money: (n: number) => string }
/** Línea bajo un campo que cambia mientras se escribe. `use` ofrece un valor: no se pone solo, para no pisar lo escrito. */
export interface FieldNote { text: string; badge?: string; warn?: boolean; use?: { label: string; value: unknown } }

export interface FieldDef {
  id: string;
  label: string;
  type: FieldType;
  required?: boolean;
  /** Obligatorio solo si se cumple. */
  requiredIf?: (v: Record<string, unknown>) => boolean;
  note?: (v: Record<string, unknown>, x: FieldContext) => FieldNote | null;
  hint?: string;
  maxLength?: number;
  min?: number;
  max?: number;
  /** En fechas: no puede haber pasado (`date` admite hoy; `datetime`, desde este momento). Al editar, la fecha ya guardada se conserva. */
  future?: boolean;
  /** En fechas: campo que marca desde o hasta qué día deja elegir el calendario. El mensaje va en `rules`. */
  after?: string;
  before?: string;
  pattern?: { regex: RegExp; message: string };
  options?: readonly { value: string; label: string; /** En `choice`: qué implica elegirla. */ hint?: string; icon?: IconName }[];
  lookup?: LookupName;
  /** Campo que acota las opciones de `lookup` a las suyas (`padre`): los locales de la marca elegida. */
  dependsOn?: string;
  /** En `multiselect`: ofrece elegir de una vez las opciones de cada `grupo` y dice, después de este texto, a qué grupos se llega. */
  groups?: string;
  /** En `location`: campo de tipo `ubigeo` que centra el mapa. */
  centerFrom?: string;
  initial?: unknown;
  /** Dato de la configuración del programa con el que empieza un alta, en lugar de `initial`. */
  initialFrom?: string;
  /** El campo existe solo si se cumple: oculto no valida ni se envía. */
  showIf?: (v: Record<string, unknown>) => boolean;
  /** Con `showIf`: en vez de desaparecer, el campo se queda en su lugar, desactivado, y este texto dice por qué. Así lo demás no se mueve. */
  idle?: string;
  /** Lo pone el formulario: ahora mismo no aplica. */
  off?: boolean;
  /** En `image` y `gallery`: el espacio donde se mostrará. */
  space?: ImageSpec;
  /** Ocupa las dos columnas. */
  wide?: boolean;
  /** Solo lectura al editar (identificadores). */
  lockedOnEdit?: boolean;
  module?: string;
  /** Regla del programa de la que depende. */ rule?: keyof ProgramConfig['reglas'];
}

/** `step`: al registrar, las secciones con el mismo paso se muestran juntas y se avanza paso a paso. Al editar se ve todo en una página. */
export interface FormSection { /** Para abrirla sola desde la página del registro. */ id?: string; title: string; description?: string; step?: string; fields: readonly FieldDef[] }

export interface FormRule {
  field: string;
  message: string;
  valid: (v: Record<string, unknown>) => boolean;
}

export interface FormDef {
  /** Formulario largo o ancho: página propia. Sin esto se abre sobre el listado: en el panel lateral o, con un solo campo, en un modal. */
  page?: boolean;
  /** Registros que se pueden editar, si no son todos. El servidor aplica la misma regla. */
  when?: (r: Row) => boolean;
  sections: readonly FormSection[];
  rules?: readonly FormRule[];
  /** Cómo se verá lo que se escribe. El componente recibe `values`, `context` y `done`, que se llama al cerrar. */
  preview?: () => Promise<Type<unknown>>;
  /** Se puede duplicar: el alta se abre con los datos de otro registro. `clear` son los campos que se dejan vacíos y `note` dice qué falta. */
  duplicate?: { clear: readonly string[]; note: string };
}

/** `decimal` se valida como texto en el motor de Excel y como número en la API. */
export type ImportColumn = BulkColumn & { decimal?: boolean; lookup?: LookupName; /** Fecha que no puede haber pasado. */ future?: boolean; /** Obligatorio en el formulario, pero en el Excel puede quedar para después. */ later?: boolean; /** Varios IDs en la celda, separados por punto y coma. */ list?: boolean; /** Solo al crear: en un registro que ya existe no cambia. */ fixed?: boolean; /** Módulo del que depende: sin él, la columna no va. */ module?: string; /** Regla del programa que la vuelve obligatoria. */ rule?: keyof ProgramConfig['reglas']; /** Regla del programa con la que esta columna sobra. */ unless?: keyof ProgramConfig['reglas'] };

export interface ImportDef {
  /** Qué pasa con lo importado, si no es evidente. */
  note?: string;
  /** Listado de lo que quedó por completar, al terminar. */
  pending?: { label: string; query: Record<string, string> };
  template: string;
  columns: readonly ImportColumn[];
  keyOf?: (v: BulkValues) => string;
  /** Listas de IDs que ayudan a llenar el Excel. */
  guides?: readonly { label: string; lookup: LookupName }[];
}

/** Acceso directo a los registros con datos obligatorios sin llenar, para completarlos con el mismo Excel de importar. `filter` es el listado de los incompletos. */
export interface CompleteDef { note: string; filter: { id: string; value: string } }

/**
 * Carga masiva de imágenes. El nombre del archivo es el ID del registro (`125.jpg`) y, si el formulario tiene más de una imagen, su sufijo (`125-detalle.jpg`).
 * `missing` es el filtro del listado con los registros que aún no tienen la principal.
 */
export interface ImagesDef { missing: { id: string; value: string }; suffixes?: Readonly<Record<string, string>> }
/** A qué registro y campo va un archivo según su nombre. Sin `id`, `motivo` dice por qué no se pudo asignar. */
export interface ImageMatch { nombre: string; id: number | null; campo: string | null; registro: string; reemplaza: boolean; motivo: string; /** Cómo se reconoció. */ por: 'id' | 'nombre' | null; /** Sin `id`: los que más se parecen, hasta tres. */ sugerencias: ImageSuggestion[]; }
export interface ImageSuggestion { id: number; campo: string; registro: string; /** Marca o segmento. */ detalle: string; reemplaza: boolean }
export interface ImageAssignment { nombre: string; id: number; campo: string }

export interface ResourceEndpoints {
  list: string;
  detail: (id: number) => string;
  save: string;
  toggle: string;
  toggleMany: string;
  activity: (id: number) => string;
  related: (id: number) => string;
  impact: string;
  cancel: string;
  cancelBatch: string;
  images: string;
  exportXlsx: string;
  importXlsx: string;
  importErrors: string;
  /** Los registros actuales en el formato de importar, con su ID, para corregirlos y volver a subirlos. */
  currentXlsx: string;
  matchImages: string;
  /** Un RAR se abre en el servidor: primero dice qué trae y luego guarda lo asignado. */
  openArchive: string;
  uploadArchive: string;
}

/**
 * Acción propia de un recurso, sobre un registro, que abre su diálogo. Pide la acción «editar». El diálogo recibe `def`, `row` y `done`,
 * que se llama al cerrar con `true` si cambió algo. Si el programa no usa `module`, la acción desaparece.
 * Con `onCreate` también se abre al registrar uno nuevo.
 */
export interface RowActionDef { id: string; label: (r: Row) => string; icon: IconName; when: (r: Row) => boolean; module?: string; onCreate?: boolean; load: () => Promise<Type<unknown>> }

export interface RowDownload { id: string; label: string; path: (row: Row) => string; when?: (row: Row) => boolean }

/**
 * Tarjeta de un registro (siempre en móvil). De arriba abajo: quién es, cómo está, sus datos y un pie.
 * El ID no va aquí: está en el detalle y en la tabla. Los datos van de a dos; uno suelto va en `meta` o en el pie.
 */
export interface CardDef {
  /** Nombre del registro: el de la tarjeta, la primera columna y los avisos. */
  title: string;
  /** Dato que encabeza la tarjeta en lugar de `title`, p. ej. la persona en una inscripción. */
  heading?: string;
  /** Columna que completa el nombre, p. ej. el apellido. */
  titleExtra?: string;
  subtitle?: string;
  /** Columna que distingue registros con el mismo nombre, p. ej. la marca de un local. Se suma donde el nombre va solo: ficha, confirmaciones y avisos. */
  qualifier?: string;
  /** Foto a todo el ancho. */
  image?: string;
  /** Logo junto al título, en un círculo. Sin imagen se ven las iniciales. */
  thumb?: string; /** Foto de lo que trata el registro (el beneficio de un canje), en lugar del ícono. */ photo?: string;
  /** El registro no dice más que su fila: al abrirlo se abre la ficha de quien trata, la del `ref` de su título. Sin esa ficha o sin permiso, se abre la suya. */
  opensRef?: true;
  /** Iniciales aunque no haya `thumb` (personas). Un texto es la columna de la que salen; `true`, el título. */
  initials?: true | string;
  /** Dato corto junto al estado, p. ej. «Orden 1». `metaLabel` cambia su etiqueta; vacía, la quita. */
  meta?: string;
  metaLabel?: string;
  /** Una fecha unida a otra con `cell.join` se lee como rango y ocupa las dos columnas. */
  fields: readonly string[];
  /** Una línea al pie: enlace, etiquetas (tipo `list`) o un dato con su etiqueta. `empty` lo reemplaza cuando no hay. */
  footer?: { field?: string; /** Solo el día, sin la hora. */ dateOnly?: boolean; /** El estado va aquí, a la izquierda, y no en su propia fila. Con `state`, un registro inactivo muestra solo «Inactivo». */ status?: boolean; /** Columna de tipo `state` que va a la izquierda; la etiqueta pasa junto al dato. */ state?: string; /** Columna que lo completa: mes y año. */ extra?: string; label?: string; empty?: string };
}

/** Cifra sobre todo el resultado filtrado, no solo la página. La calcula el servidor y llega en `totales[id]`; si no llega, no se muestra. */
export interface TotalDef { id: string; label: string; op: 'count' | 'sum' | 'distinct'; /** Columna que suma o de la que cuenta valores distintos. */ field?: string; format?: 'money'; /** Desaparece si el programa no usa ese módulo. */ module?: string }

/**
 * Ficha de un registro. `groups` ordena sus datos de lo más a lo menos importante; sin grupos se listan todas las columnas.
 * `extra` son datos que no están en el listado: se piden con el registro completo. `activity` agrega la pestaña de visitas y canjes.
 */
export interface DetailDef { groups: readonly { title: string; icon?: IconName; fields: readonly string[]; /** `id` de la sección del formulario que lo edita, en la página del registro. */ section?: string }[]; extra?: readonly ColumnDef[]; activity?: boolean; }

/** Una pestaña de la página de un registro. */
export interface HubTab {
  id: string;
  label: string;
  /** Listado de otro módulo que ya está en `related`, con estas columnas. Sin ese módulo o sin permiso, desaparece. */
  list: {
    module: string; columns: readonly string[];
    /** Título del listado, si el del módulo no se entiende aquí. */
    title?: string;
    /** Filtro de ese módulo, con opciones fijas, que se ofrece aquí. */
    filter?: string;
    /** Si no se cumple, el registro no lleva este listado: los invitados de un evento masivo. */
    when?: (r: Row) => boolean;
    /** Alta desde aquí: `field` llega con este registro. Con `form` se abre en el panel; sin él, en la página de ese módulo. */
    create?: { field: string; form?: () => ResourceDef };
  };
}
/** Página propia de un registro del que dependen otros: cabecera, datos y un listado por módulo. Desde otro módulo se sigue abriendo su ficha en el panel. */
export interface HubDef { /** Sin pestañas: los datos y los listados, uno debajo del otro. Para un registro con un solo listado. */ flat?: boolean; /** Logo junto al nombre, en un círculo. */ image?: string; /** Foto junto al nombre. */ photo?: string; /** Iniciales junto al nombre: personas. */ initials?: boolean; /** Datos de la ficha que esta página ya muestra en otro lugar. */ hide?: readonly string[]; /** Columna `state` que acompaña a «Activo». */ status?: string; /** Datos bajo el nombre. */ facts: readonly string[]; /** Columnas numéricas que se leen de un vistazo bajo el nombre. Reemplazan a las tarjetas de datos. */ figures?: readonly string[]; /** Botón que abre, en el panel, otro registro del que habla esta página. `id`: campo con su ID. */ open?: { label: string; module: string; id: string }; /** Columna con la cantidad que muestra cada pestaña. */ counts: readonly { field: string; tab: string }[]; tabs: readonly HubTab[] }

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
  /** `by`: con ese orden, los registros van antes por este dato. El orden de un banner solo cuenta dentro de su segmento. */
  sort: { id: string; desc: boolean; by?: string };
  detail?: DetailDef;
  hub?: HubDef;
  /** Pestaña «Relacionados» de la ficha. */
  related?: readonly RelatedDef[];
  dependents?: readonly DependentDef[];
  /** Se pueden cargar imágenes de muchos registros a la vez. Pide el permiso de editar. */
  images?: ImagesDef;
  /** Cargas que son un módulo aparte y se abren desde este listado. */
  uploads?: readonly { module: string; label: string }[];
  /** Módulos que se consultan desde este listado y no están en el menú. */
  shortcuts?: readonly { module: string; label: string }[];
  /** Tiene estado activo o inactivo con interruptor. */
  toggle?: boolean;
  /** Si `field` es verdadero, el registro no se muestra aunque esté activo: en lugar de «Activo» se lee `text`, que dice por qué. */
  hiddenBy?: { field: string; text: string };
  /** Activo, pero con un paso pendiente: se ve `look` en lugar de «Activo». */
  pending?: { when: (r: Row) => boolean; look: StatusLook };
  notices?: readonly NoticeDef[];
  cancel?: CancelDef;
  actions?: readonly RowActionDef[];
  form?: FormDef;
  importer?: ImportDef;
  complete?: CompleteDef;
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

/** Cambio de estado en bloque: lo que no se pudo vuelve con su motivo y no detiene al resto. */
export interface BulkResult { actualizados: number[]; errores: { id: number; mensaje: string }[] }

export interface ActivityItem { tipo: 'visita' | 'canje'; fecha: string; detalle: string }
export interface ActivitySummary { desde: string; visitas: number; canjes: number; recientes: ActivityItem[] }

/** Sin `modulo` e `id`, la persona no puede abrirlo y se lee como texto. */
export interface RelatedItem { modulo?: string; id?: number; titulo: string; detalle?: string; fecha?: string; estado?: boolean; imagen?: string | null }
/** `grupo` es el módulo relacionado. Los que la persona no puede ver no llegan. */
export interface RelatedGroup { grupo: string; total: number; registros: RelatedItem[] }

/** Un VIN o un participante elegido como invitado. */
export interface GuestPick { id: number; nombre: string }
export interface Guests { segmentos: number[]; vines: GuestPick[]; participantes: GuestPick[] }
/** `repetidos`: llegaron por más de un camino. `sinParticipante`: VIN que aún no tienen dueño. `inscritosFuera`: ya inscritos que no están invitados. */
export interface GuestCount { total: number; repetidos: number; sinParticipante: number; inscritosFuera: number }
export interface GuestFile { vines: GuestPick[]; participantes: GuestPick[]; errores: ImportRowError[] }

export interface ImportRowError { fila: number; columna: string; mensaje: string }
/** `guardado` es false solo cuando fue una revisión (`validar=1`). */
/** Un dato que cambia en un registro que ya existe. */
export interface ImportChange { fila: number; id: number; registro: string; dato: string; antes: string; ahora: string }
/** `correctos` son las filas que se guardan: `creados` más `actualizados`. */
export interface ImportSummary { total: number; correctos: number; creados: number; actualizados: number; sinCambios: number; conError: number; errores: ImportRowError[]; cambios: ImportChange[]; guardado: boolean }
