import { MODULES } from '../../core/access/modules';
import { CHANGE_ACTIONS } from '../../shared/resource/change-list.component';
import { FilterDef, ResourceDef } from '../../shared/resource/resource.model';

export const USUARIOS: ResourceDef = {
  module: 'usuarios', titulo: 'Usuarios', singular: 'usuario', plural: 'usuarios', nuevo: 'Nuevo usuario', icon: 's:user-rounded', view: 'table', toggle: true, sort: { id: 'nombre', desc: false },
  search: { placeholder: 'Nombre o correo', fields: ['nombre', 'correo'] },
  filters: [{ id: 'rolId', label: 'Rol', type: 'select', lookup: 'roles' }, { id: 'estado', label: 'Estado', type: 'select', options: [{ value: '1', label: 'Activo' }, { value: '0', label: 'Inactivo' }] }],
  card: { title: 'nombre', subtitle: 'correo', meta: 'rol', fields: [], footer: { field: 'ultimoIngreso', label: 'Último ingreso', empty: 'Aún no ingresa' } },
  changes: true,
  columns: [{ id: 'nombre', header: 'Nombre', sortable: true, cell: { header: 'Usuario', below: ['correo'] } }, { id: 'correo', header: 'Correo', sortable: true }, { id: 'rol', header: 'Rol', sortable: true, ref: { module: 'roles', id: 'rolId' } }, { id: 'ultimoIngreso', header: 'Último ingreso', type: 'datetime', sortable: true }],
  form: { sections: [{ title: 'Datos del usuario', description: 'Al crearlo, recibe un correo para definir su contraseña.', fields: [
    { id: 'nombre', label: 'Nombre completo', type: 'text', required: true, maxLength: 80 }, { id: 'correo', label: 'Correo', type: 'email', required: true, maxLength: 120, lockedOnEdit: true }, { id: 'rolId', label: 'Rol', type: 'select', lookup: 'roles', required: true },
  ] }] },
};

export const ROLES: ResourceDef = {
  module: 'roles', titulo: 'Roles y permisos', singular: 'rol', plural: 'roles', nuevo: 'Nuevo rol', icon: 's:shield-keyhole', view: 'table', sort: { id: 'id', desc: false },
  search: { placeholder: 'Nombre del rol', fields: ['nombre', 'descripcion'] },
  card: { title: 'nombre', subtitle: 'descripcion', fields: ['usuarios', 'modulos'] },
  related: [{ module: 'usuarios', filter: 'rolId' }],
  columns: [{ id: 'nombre', header: 'Nombre', sortable: true, cell: { header: 'Rol', below: ['descripcion'] } }, { id: 'descripcion', header: 'Descripción', wide: true }, { id: 'usuarios', header: 'Usuarios', type: 'number', count: { module: 'usuarios', filter: 'rolId' } }, { id: 'modulos', header: 'Módulos', type: 'number' }],
  form: { page: true, sections: [
    { title: 'Datos del rol', fields: [{ id: 'nombre', label: 'Nombre del rol', type: 'text', required: true, maxLength: 40 }, { id: 'descripcion', label: 'Descripción', type: 'text', maxLength: 120 }] },
    { title: 'Permisos por módulo', description: 'El menú y el acceso por URL salen de aquí.', fields: [{ id: 'permisos', label: 'Permisos', type: 'permissions', required: true, wide: true }] },
  ] },
};

const VISTAS = [{ module: 'cambios', label: 'Cambios' }, { module: 'importaciones', label: 'Importaciones' }, { module: 'descargas', label: 'Descargas' }];
/** Iguales entre vistas: al pasar de una a otra se sigue viendo a la misma persona, módulo y fechas. */
const COMUNES: readonly FilterDef[] = [
  { id: 'periodo', label: 'Periodo', type: 'daterange', field: 'fecha' }, { id: 'usuarioId', label: 'Persona', type: 'select', lookup: 'usuarios' },
  { id: 'modulo', label: 'Módulo', type: 'select', options: MODULES.filter(m => !m.dentroDe && m.acciones.some(a => a === 'editar' || a === 'importar')).map(m => ({ value: m.id, label: m.nombre, module: m.id })) },
];
/** Todo lo que se cambió desde el panel. El servidor solo envía cambios de módulos que la persona puede ver. */
export const CAMBIOS: ResourceDef = {
  module: 'cambios', titulo: 'Registro de cambios', views: VISTAS, singular: 'cambio', plural: 'cambios', icon: 's:history', view: 'table', sort: { id: 'fecha', desc: true },
  search: { placeholder: 'Registro, persona o dato que cambió', fields: ['registro', 'usuario', 'moduloTexto', 'resumen'] },
  filters: [
    ...COMUNES,
    { id: 'accion', label: 'Acción', type: 'select', options: Object.entries(CHANGE_ACTIONS).map(([value, a]) => ({ value, label: a.label })) },
  ],
  totals: [{ id: 'registros', label: 'Cambios', op: 'count' }, { id: 'personas', label: 'Personas', op: 'distinct', field: 'usuarioId' }],
  card: { title: 'registro', subtitle: 'moduloTexto', fields: ['usuario', 'resumen'], footer: { field: 'fecha', state: 'accion', label: '', empty: '—' } },
  columns: [
    { id: 'fecha', header: 'Fecha y hora', type: 'datetime', sortable: true }, { id: 'usuario', header: 'Persona', sortable: true, ref: { module: 'usuarios', id: 'usuarioId' } }, { id: 'accion', header: 'Acción', type: 'state', states: CHANGE_ACTIONS },
    { id: 'registro', header: 'Registro', sortable: true, ref: { from: 'modulo', id: 'registroId' }, cell: { below: ['moduloTexto'] } }, { id: 'moduloTexto', header: 'Módulo', sortable: true }, { id: 'resumen', header: 'Datos que cambiaron', wide: true },
  ],
  detail: { groups: [{ title: '', fields: ['accion', 'registro', 'moduloTexto', 'usuario', 'fecha'] }], changes: true },
};

/** Los Excel que se importaron. Las revisiones que nadie confirmó no aparecen. */
export const IMPORTACIONES: ResourceDef = {
  module: 'importaciones', titulo: 'Registro de cambios', views: VISTAS, singular: 'importación', plural: 'importaciones', icon: 's:upload-minimalistic', view: 'table', sort: { id: 'fecha', desc: true },
  search: { placeholder: 'Archivo, persona o módulo', fields: ['archivo', 'usuario', 'moduloTexto'] }, filters: COMUNES,
  totals: [{ id: 'registros', label: 'Importaciones', op: 'count' }, { id: 'correctos', label: 'Filas guardadas', op: 'sum', field: 'correctos' }, { id: 'conError', label: 'Filas con errores', op: 'sum', field: 'conError' }],
  card: { title: 'archivo', subtitle: 'moduloTexto', meta: 'usuario', metaLabel: '', fields: ['correctos', 'conError'], footer: { field: 'fecha', state: 'resultado', label: '', empty: '—' } },
  columns: [
    { id: 'archivo', header: 'Archivo', sortable: true, cell: { below: ['moduloTexto'] } }, { id: 'moduloTexto', header: 'Módulo', sortable: true }, { id: 'fecha', header: 'Fecha y hora', type: 'datetime', sortable: true }, { id: 'usuario', header: 'Persona', sortable: true, ref: { module: 'usuarios', id: 'usuarioId' } },
    { id: 'resultado', header: 'Resultado', type: 'state', states: { completa: { label: 'Completa', tone: 'success', icon: 's:check-circle' }, parcial: { label: 'Con errores', tone: 'warning', icon: 's:danger-triangle' }, fallida: { label: 'No se guardó', tone: 'danger', icon: 's:close-circle' } } },
    { id: 'total', header: 'Filas', type: 'number', hidden: true }, { id: 'correctos', header: 'Guardadas', type: 'number', sortable: true }, { id: 'conError', header: 'Con errores', type: 'number', sortable: true },
  ],
  detail: { groups: [{ title: '', fields: ['resultado', 'moduloTexto', 'usuario', 'fecha', 'total', 'correctos', 'conError'] }], extra: [{ id: 'errores', header: 'Errores' }], errors: true },
  downloads: [{ id: 'errores', label: 'Descargar errores', path: r => `/seguridad/importaciones/descargar-errores/${r.id}`, when: r => Number(r['conError']) > 0 }],
};

/** Los Excel que salieron del panel: varios llevan datos personales. */
export const DESCARGAS: ResourceDef = {
  module: 'descargas', titulo: 'Registro de cambios', views: VISTAS, singular: 'descarga', plural: 'descargas', icon: 's:download-minimalistic', view: 'table', sort: { id: 'fecha', desc: true },
  search: { placeholder: 'Contenido, persona o filtro', fields: ['contenido', 'usuario', 'filtros'] },
  // El filtro de módulo tiene su propio id: aquí también hay reportes, que en las otras vistas no existen.
  filters: [COMUNES[0], COMUNES[1], { id: 'origen', label: 'Módulo', type: 'select', field: 'modulo', options: MODULES.filter(m => m.acciones.includes('exportar')).map(m => ({ value: m.id, label: m.grupo === 'Reportes' ? `Reporte: ${m.nombre}` : m.nombre, module: m.id })) }],
  totals: [{ id: 'registros', label: 'Descargas', op: 'count' }, { id: 'filas', label: 'Filas descargadas', op: 'sum', field: 'filas' }, { id: 'personas', label: 'Personas', op: 'distinct', field: 'usuarioId' }],
  card: { title: 'contenido', meta: 'usuario', metaLabel: '', fields: ['filas', 'filtros'], footer: { field: 'fecha', label: 'Fecha', empty: '—' } },
  columns: [
    { id: 'contenido', header: 'Contenido', sortable: true }, { id: 'fecha', header: 'Fecha y hora', type: 'datetime', sortable: true }, { id: 'usuario', header: 'Persona', sortable: true, ref: { module: 'usuarios', id: 'usuarioId' } },
    { id: 'filas', header: 'Filas', type: 'number', sortable: true }, { id: 'filtros', header: 'Filtros usados', wide: true, empty: 'Ninguno' },
  ],
};

export const MENUS: ResourceDef = {
  module: 'menus', titulo: 'Menú', singular: 'opción', plural: 'opciones', icon: 's:hamburger-menu', view: 'table', toggle: true, sort: { id: 'orden', desc: false },
  search: { placeholder: 'Opción o grupo', fields: ['nombre', 'grupo'] },
  card: { title: 'nombre', subtitle: 'grupo', meta: 'orden', fields: [], footer: { field: 'url', empty: 'Sin ruta' } },
  columns: [{ id: 'orden', header: 'Orden', type: 'number', sortable: true }, { id: 'nombre', header: 'Opción', sortable: true }, { id: 'grupo', header: 'Grupo', sortable: true }, { id: 'dentroDe', header: 'Se abre desde', empty: 'El menú' }, { id: 'url', header: 'Ruta' }],
  form: { sections: [{ title: 'Datos de la opción', fields: [
    { id: 'nombre', label: 'Nombre en el menú', type: 'text', required: true, maxLength: 40 }, { id: 'grupo', label: 'Grupo', type: 'text', required: true, maxLength: 40 }, { id: 'orden', label: 'Orden', type: 'integer', min: 1, max: 999, required: true }, { id: 'url', label: 'Ruta', type: 'text', required: true, lockedOnEdit: true },
  ] }] },
};
