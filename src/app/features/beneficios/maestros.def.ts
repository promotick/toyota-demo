import { ResourceDef } from '../../shared/resource/resource.model';
import { OCULTO_POR_MARCA } from './visibilidad';
import { LOGO_MARCA } from '../image-specs';

const ESTADO = { id: 'estado', label: 'Estado', type: 'select' as const, options: [{ value: '1', label: 'Activo' }, { value: '0', label: 'Inactivo' }] };
const CATALOGO_GUIA = [{ label: 'Segmentos', lookup: 'catalogos' as const }];

export const CATEGORIAS: ResourceDef = {
  module: 'categorias', titulo: 'Categorías', singular: 'categoría', plural: 'categorías', nuevo: 'Nueva categoría', icon: 's:tag', view: 'table', toggle: true, sort: { id: 'orden', desc: false },
  search: { placeholder: 'Nombre de la categoría', fields: ['nombre'] }, filters: [{ id: 'catalogoId', label: 'Segmento', type: 'select', lookup: 'catalogos', field: 'catalogoIds' }, ESTADO, { id: 'conImagen', label: 'Imagen', type: 'select', options: [{ value: '1', label: 'Con imagen' }, { value: '0', label: 'Sin imagen' }] }],
  images: { missing: { id: 'conImagen', value: '0' } },
  card: { title: 'nombre', image: 'imagen', meta: 'orden', fields: [], footer: { field: 'catalogos', empty: 'Sin segmentos' } },
  columns: [
    { id: 'id', header: 'ID', type: 'number', sortable: true }, { id: 'nombre', header: 'Nombre', sortable: true, cell: { header: 'Categoría', image: 'imagen' } }, { id: 'imagen', header: 'Imagen', type: 'image' },
    { id: 'catalogos', header: 'Segmentos', type: 'list', ref: { module: 'catalogos', id: 'catalogoIds' } }, { id: 'beneficios', header: 'Beneficios', type: 'number', sortable: true, count: { module: 'beneficios', filter: 'categoriaId' } }, { id: 'orden', header: 'Orden', type: 'number', sortable: true },
  ],
  related: [{ module: 'beneficios', filter: 'categoriaId' }, { module: 'marcas', filter: 'categoriaId', show: { detail: '' } }],
  dependents: [{ module: 'beneficios', filter: 'categoriaId' }],
  endpoints: { list: '/beneficios/categorias/listar-categorias', save: '/beneficios/categorias/guardar-categoria' },
  form: { sections: [{ title: 'Datos de la categoría', fields: [
    { id: 'nombre', label: 'Nombre de categoría', type: 'text', required: true, maxLength: 60 },
    { id: 'orden', label: 'Orden', type: 'integer', min: 1, max: 999, required: true },
    { id: 'catalogoIds', label: 'Segmentos', type: 'multiselect', lookup: 'catalogos', required: true, wide: true, hint: 'Puede estar en varios.' },
    { id: 'imagen', label: 'Imagen', type: 'image' },
  ] }] },
  importer: { template: 'formato-carga-categoria', keyOf: v => String(v['nombre']).toLowerCase(), guides: CATALOGO_GUIA, columns: [
    { key: 'nombre', title: 'Nombre categoría', type: 'text', required: true, maxLength: 60, help: 'Nombre único.', example: 'Gastronomía' },
    { key: 'catalogoIds', title: 'ID segmento', aliases: ['ID catálogo'], type: 'text', list: true, lookup: 'catalogos', required: true, help: 'Uno o varios de la lista Segmentos, separados por punto y coma.', example: '1; 2' },
    { key: 'orden', title: 'Orden', type: 'integer', min: 1, required: true, help: 'Posición en la web.', example: 1 },
  ] },
};

export const MARCAS: ResourceDef = {
  module: 'marcas', titulo: 'Marcas', singular: 'marca', plural: 'marcas', nuevo: 'Nueva marca', icon: 's:shop-2', view: 'table', toggle: true, sort: { id: 'nombre', desc: false },
  search: { placeholder: 'Nombre de la marca', fields: ['nombre'] }, filters: [{ id: 'categoriaId', label: 'Categoría', type: 'select', lookup: 'categorias' }, ESTADO, { id: 'conLogo', label: 'Logo', type: 'select', options: [{ value: '1', label: 'Con logo' }, { value: '0', label: 'Sin logo' }] }],
  images: { missing: { id: 'conLogo', value: '0' } },
  card: { title: 'nombre', subtitle: 'categoria', thumb: 'imagen', fields: ['locales', 'beneficios'], footer: { status: true, field: 'departamentos', empty: 'Sin locales activos' } },
  columns: [
    { id: 'id', header: 'ID', type: 'number', sortable: true }, { id: 'nombre', header: 'Nombre', sortable: true, cell: { header: 'Marca', image: 'imagen' } },
    { id: 'imagen', header: 'Imagen', type: 'image' }, { id: 'categoria', header: 'Categoría', sortable: true, ref: { module: 'categorias', id: 'categoriaId' } }, { id: 'web', header: 'Página web', type: 'link' }, { id: 'orden', header: 'Orden', type: 'number', sortable: true, empty: 'Al final' }, { id: 'beneficios', header: 'Beneficios', type: 'number', sortable: true, count: { module: 'beneficios', filter: 'marcaId' } },
    { id: 'locales', header: 'Locales', type: 'number', sortable: true, count: { module: 'locales', filter: 'marcaId' } },
    { id: 'departamentos', header: 'Departamentos con locales', type: 'list', hidden: true },
  ],
  detail: {
    groups: [
      { title: 'Datos', icon: 's:shop-2', section: 'datos', fields: ['id', 'categoria', 'web', 'orden', 'departamentos'] },
    ],
  },
  hub: {
    image: 'imagen', facts: ['categoria'], hide: ['categoria'], counts: [{ field: 'locales', tab: 'locales' }, { field: 'beneficios', tab: 'beneficios' }],
    tabs: [
      { id: 'locales', label: 'Locales', list: { module: 'locales', columns: ['nombre', 'direccion', 'horario', 'telefono'], create: { field: 'marcaId' } } },
      { id: 'beneficios', label: 'Beneficios', list: { module: 'beneficios', columns: ['titulo', 'categoria', 'precio', 'campania'], create: { field: 'marcaId' } } },
      { id: 'bloqueos', label: 'Bloqueos', list: { module: 'bloqueos', columns: ['motivo', 'desde', 'hasta', 'aplicaA', 'situacion'], create: { field: 'marcaId', form: () => BLOQUEOS } } },
      { id: 'canjes', label: 'Canjes', list: { module: 'reporte-canjes', columns: ['promocion', 'fecha', 'cupon', 'participante'] } },
    ],
  },
  related: [
    { module: 'locales', filter: 'marcaId', show: { detail: 'direccion' } }, { module: 'beneficios', filter: 'marcaId', show: { detail: 'categoria' } }, { module: 'bloqueos', filter: 'marcaId', show: { detail: 'aplicaA', date: 'desde' } },
    { module: 'reporte-canjes', filter: 'marcaId', title: 'Canjes de los últimos 12 meses', months: 12, show: { title: 'promocion', detail: 'cupon', date: 'fecha', link: { module: 'beneficios', id: 'promocionId' } } },
  ],
  dependents: [{ module: 'beneficios', filter: 'marcaId', hides: true }, { module: 'locales', filter: 'marcaId', hides: true }],
  endpoints: { save: '/beneficios/marcas/actualizar' },
  form: { sections: [{ id: 'datos', title: 'Datos de la marca', fields: [
    { id: 'nombre', label: 'Nombre de marca', type: 'text', required: true, maxLength: 60, wide: true },
    { id: 'categoriaId', label: 'Categoría', type: 'select', lookup: 'categorias', required: true }, { id: 'orden', label: 'Orden', type: 'integer', min: 1, max: 999, hint: 'La portada muestra las 9 primeras. Vacío: al final.' },
    { id: 'web', label: 'Página web', type: 'url', maxLength: 300, wide: true, hint: 'Se muestra en los beneficios de la marca.' },
    { id: 'imagen', label: 'Imagen', type: 'image', space: LOGO_MARCA, hint: 'Se muestra en un círculo: deja aire en las esquinas.' },
  ] }] },
  importer: { template: 'formato-carga-marca', note: 'El logo no va en el Excel: se agrega al editar cada marca.', keyOf: v => String(v['nombre']).toLowerCase(), guides: [{ label: 'Categorías', lookup: 'categorias' }], columns: [
    { key: 'nombre', title: 'Nombre marca', type: 'text', required: true, maxLength: 60, help: 'Nombre único.', example: 'Café Central' },
    { key: 'categoriaId', title: 'ID categoría', type: 'integer', lookup: 'categorias', required: true, help: 'ID de la lista Categorías.', example: 2 },
    { key: 'web', title: 'Página web', type: 'text', maxLength: 300, help: 'Dirección https://', example: 'https://ejemplo.com' },
    { key: 'orden', title: 'Orden', type: 'integer', min: 1, help: 'Posición en la portada. Vacío: al final.', example: 1 },
  ] },
};

export const LOCALES: ResourceDef = {
  module: 'locales', titulo: 'Locales', singular: 'local', plural: 'locales', nuevo: 'Nuevo local', icon: 's:map-point', view: 'table', toggle: true, sort: { id: 'nombre', desc: false },
  search: { placeholder: 'Nombre, dirección, distrito o marca', fields: ['nombre', 'direccion', 'zona', 'marca'] },
  filters: [{ id: 'marcaId', label: 'Marca', type: 'select', lookup: 'marcas' }, { id: 'departamentoId', label: 'Departamento', type: 'select', lookup: 'localizaciones' }, ESTADO,
    { id: 'beneficioId', label: 'Beneficio', type: 'record', module: 'beneficios', name: ['titulo'], field: 'beneficioIds' }],
  card: { title: 'nombre', subtitle: 'marca', qualifier: 'marca', thumb: 'marcaImagen', initials: 'marca', fields: ['direccion', 'zona'], footer: { status: true, field: 'telefono', empty: 'Sin teléfono' } },
  columns: [
    { id: 'nombre', header: 'Nombre', sortable: true, cell: { header: 'Local', image: 'marcaImagen', below: ['marca'] } }, { id: 'marca', header: 'Marca', sortable: true, ref: { module: 'marcas', id: 'marcaId' } }, { id: 'id', header: 'ID', type: 'number', sortable: true }, { id: 'marcaId', header: 'ID marca', type: 'number', hidden: true },
    { id: 'direccion', header: 'Dirección', cell: { below: ['zona'] } }, { id: 'zona', header: 'Zona', sortable: true }, { id: 'horario', header: 'Horario', type: 'note', empty: 'Sin horario' },
    { id: 'telefono', header: 'Teléfono', type: 'phone' }, { id: 'correo', header: 'Correo', hidden: true },
    { id: 'departamento', header: 'Departamento', sortable: true, hidden: true }, { id: 'provincia', header: 'Provincia', hidden: true }, { id: 'distrito', header: 'Distrito', hidden: true }, { id: 'ubigeo', header: 'Ubigeo', hidden: true },
    { id: 'latitud', header: 'Latitud', hidden: true }, { id: 'longitud', header: 'Longitud', hidden: true }, { id: 'marcaInactiva', header: 'Marca inactiva', type: 'boolean', hidden: true }, { id: 'marcaImagen', header: 'Logo de la marca', type: 'image', hidden: true, screenOnly: true },
  ],
  hiddenBy: 'marcaInactiva', notices: [OCULTO_POR_MARCA],
  shortcuts: [{ module: 'bloqueos', label: 'Bloqueos' }],
  detail: {
    groups: [
      { title: 'Información general', icon: 's:shop-2', fields: ['id', 'marca', 'telefono', 'correo', 'horario'] },
      { title: 'Ubicación', icon: 's:map-point', fields: ['zona', 'direccion', 'ubicacion'] },
    ],
    extra: [{ id: 'ubicacion', header: 'Ubicación en el mapa', type: 'map' }],
  },
  related: [
    { module: 'bloqueos', filter: 'localId', show: { detail: 'aplicaA', date: 'desde' } },
    { module: 'beneficios', filter: 'localId', title: 'Beneficios que participan', show: { detail: 'categoria' } },
  ],
  endpoints: { save: '/beneficios/locales/actualizar' },
  form: {
    page: true,
    sections: [
      { title: 'Información general', step: 'Información', fields: [
        { id: 'nombre', label: 'Nombre del local', type: 'text', required: true, maxLength: 80 }, { id: 'marcaId', label: 'Marca', type: 'select', lookup: 'marcas', required: true },
        { id: 'telefono', label: 'Teléfono', type: 'phone', hint: 'Si es fijo, con el código de ciudad.' }, { id: 'correo', label: 'Correo', type: 'email', maxLength: 120 },
        { id: 'horario', label: 'Horario', type: 'textarea', maxLength: 200, wide: true, hint: 'Ej. Lun a Vie: 10:00 a 21:00. Sáb: 10:00 a 14:00.' },
      ] },
      { title: 'Dirección', step: 'Dirección', fields: [
        { id: 'ubigeo', label: 'Departamento, provincia y distrito', type: 'ubigeo', required: true, wide: true },
        { id: 'direccion', label: 'Dirección completa', type: 'text', required: true, maxLength: 160, wide: true },
        { id: 'ubicacion', label: 'Ubicación en el mapa', type: 'location', centerFrom: 'ubigeo', required: true, wide: true },
      ] },
    ],
  },
  importer: { template: 'formato-carga-local', keyOf: v => `${v['marcaId']}|${String(v['nombre']).toLowerCase()}`, guides: [{ label: 'Marcas', lookup: 'marcas' }, { label: 'Distritos', lookup: 'distritos' }],
    columns: [
      { key: 'marcaId', title: 'ID marca', type: 'integer', lookup: 'marcas', required: true, help: 'ID de la lista Marcas.', example: 1 },
      { key: 'nombre', title: 'Nombre local', type: 'text', required: true, maxLength: 80, help: 'Nombre del local.', example: 'Miraflores' },
      { key: 'distritoId', title: 'ID distrito', type: 'integer', lookup: 'distritos', required: true, help: 'ID de la lista Distritos (ubigeo).', example: 150122 },
      { key: 'direccion', title: 'Dirección local', type: 'text', required: true, maxLength: 160, help: 'Calle y número.', example: 'Av. Larco 123' },
      { key: 'latitud', title: 'Latitud', type: 'text', decimal: true, min: -90, max: 90, required: true, help: 'Grados con punto decimal.', example: '-12.1211' },
      { key: 'longitud', title: 'Longitud', type: 'text', decimal: true, min: -180, max: 180, required: true, help: 'Grados con punto decimal.', example: '-77.0297' },
      { key: 'telefono', title: 'Teléfono', type: 'text', maxLength: 20, help: 'Con prefijo si no es de Perú.', example: '+51 987 654 321' },
      { key: 'correo', title: 'Correo', type: 'text', maxLength: 120, help: 'Correo del local.', example: 'miraflores@ejemplo.com' },
      { key: 'horario', title: 'Horario', type: 'text', maxLength: 200, help: 'Texto libre, como lo verá el participante.', example: 'Lun a Dom: 10:00 a 21:00' },
    ] },
};

const SITUACION = { programado: { label: 'Programado', tone: 'info', icon: 's:hourglass' }, 'en-curso': { label: 'En curso', tone: 'warning', icon: 's:calendar' }, terminado: { label: 'Terminado', tone: 'neutral', icon: 's:check-circle' } } as const;
/** Días en que una marca, o algunos de sus locales, no atiende. Desactivado, el bloqueo deja de aplicarse. */
export const BLOQUEOS: ResourceDef = {
  module: 'bloqueos', titulo: 'Bloqueos de calendario', singular: 'bloqueo', plural: 'bloqueos', nuevo: 'Nuevo bloqueo', icon: 's:calendar', view: 'table', toggle: true, sort: { id: 'desde', desc: true },
  search: { placeholder: 'Motivo, marca o local', fields: ['motivo', 'marca', 'aplicaA'] },
  filters: [
    { id: 'marcaId', label: 'Marca', type: 'select', lookup: 'marcas' }, { id: 'localId', label: 'Local', type: 'select', lookup: 'locales', field: 'alcance' },
    { id: 'situacion', label: 'Situación', type: 'select', options: Object.entries(SITUACION).map(([value, x]) => ({ value, label: x.label })) }, ESTADO,
  ],
  card: { title: 'motivo', subtitle: 'marca', qualifier: 'marca', thumb: 'marcaImagen', initials: 'marca', fields: ['desde'], footer: { status: true, field: 'aplicaA', state: 'situacion', empty: 'Todos los locales' } },
  columns: [
    { id: 'motivo', header: 'Motivo', sortable: true, cell: { image: 'marcaImagen', below: ['marca'] } }, { id: 'marcaImagen', header: 'Logo de la marca', type: 'image', hidden: true, screenOnly: true }, { id: 'marca', header: 'Marca', sortable: true, ref: { module: 'marcas', id: 'marcaId' } }, { id: 'id', header: 'ID', type: 'number', sortable: true, hidden: true },
    { id: 'desde', header: 'Desde', type: 'date', sortable: true, cell: { header: 'Fechas', join: ['hasta'], separator: ' – ' } }, { id: 'hasta', header: 'Hasta', type: 'date' },
    { id: 'aplicaA', header: 'Aplica a', type: 'list', wide: true }, { id: 'situacion', header: 'Situación', type: 'state', states: SITUACION },
  ],
  form: {
    sections: [{ title: 'Datos del bloqueo', fields: [
      { id: 'motivo', label: 'Motivo', type: 'text', required: true, maxLength: 80, wide: true, hint: 'Ej. feriado o mantenimiento.' },
      { id: 'desde', label: 'Desde', type: 'date', required: true, future: true }, { id: 'hasta', label: 'Hasta', type: 'date', future: true, after: 'desde', hint: 'Vacío: un solo día.' },
      { id: 'marcaId', label: 'Marca', type: 'select', lookup: 'marcas', required: true, wide: true },
      { id: 'localIds', label: 'Locales', type: 'multiselect', lookup: 'locales', dependsOn: 'marcaId', wide: true, hint: 'Vacío: todos los locales de la marca.' },
    ] }],
    rules: [{ field: 'hasta', message: 'El bloqueo no puede terminar antes de empezar.', valid: v => !v['desde'] || String(v['hasta']) >= String(v['desde']) }],
  },
  importer: { template: 'formato-carga-bloqueos', keyOf: v => `${v['marcaId']}|${v['localIds'] ?? ''}|${v['desde']}`, guides: [{ label: 'Marcas', lookup: 'marcas' }, { label: 'Locales', lookup: 'locales' }], columns: [
    { key: 'marcaId', title: 'ID marca', type: 'integer', lookup: 'marcas', required: true, help: 'ID de la lista Marcas.', example: 1 },
    { key: 'localIds', title: 'ID local', type: 'text', list: true, lookup: 'locales', help: 'Uno o varios, separados por punto y coma. Vacío: todos los locales de la marca.', example: '1; 2' },
    { key: 'desde', title: 'Desde', type: 'date', required: true, help: 'AAAA-MM-DD o dd/mm/aaaa.', example: '2027-05-01' },
    { key: 'hasta', title: 'Hasta', type: 'date', help: 'Vacío: un solo día.', example: '2027-05-01' },
    { key: 'motivo', title: 'Motivo', type: 'text', required: true, maxLength: 80, help: 'Por qué no atiende.', example: 'Feriado' },
  ] },
};

export const VIN: ResourceDef = {
  module: 'vin', titulo: 'VIN', singular: 'VIN', plural: 'VIN', nuevo: 'Nuevo VIN', icon: 's:qr-code', view: 'table', toggle: true, sort: { id: 'id', desc: true },
  search: { placeholder: 'VIN o participante', fields: ['vin', 'participante'], global: ['vin'] }, filters: [{ id: 'asignacion', label: 'Asignación', type: 'select', options: [{ value: 'disponible', label: 'Disponible' }, { value: 'asignado', label: 'Asignado' }] }, { id: 'catalogoId', label: 'Segmento', type: 'select', lookup: 'catalogos' }, ESTADO],
  card: { title: 'vin', subtitle: 'catalogo', fields: [], footer: { status: true, field: 'participante', state: 'asignacion', empty: '' } },
  columns: [
    { id: 'id', header: 'ID', type: 'number', sortable: true }, { id: 'vin', header: 'VIN', sortable: true }, { id: 'asignacion', header: 'Asignación', type: 'state', states: { disponible: { label: 'Disponible', tone: 'success', icon: 's:check-circle' }, asignado: { label: 'Asignado', tone: 'neutral', icon: 's:user-rounded' } } },
    { id: 'participante', header: 'Participante', sortable: true, empty: 'Sin participante', module: 'participantes', ref: { module: 'participantes', id: 'participanteId' } }, { id: 'catalogo', header: 'Segmento', ref: { module: 'catalogos', id: 'catalogoId' } }, { id: 'catalogoId', header: 'ID segmento', type: 'number', hidden: true },
  ],
  endpoints: { save: '/administracion/vin/actualizar' },
  form: { sections: [{ title: 'Datos del vehículo', fields: [
    { id: 'vin', label: 'VIN', type: 'text', required: true, maxLength: 17, lockedOnEdit: true, hint: '17 caracteres, sin I, O ni Q.', pattern: { regex: /^[A-HJ-NPR-Z0-9]{17}$/, message: 'Escribe los 17 caracteres en mayúsculas, sin I, O ni Q.' } },
    { id: 'catalogoId', label: 'Segmento', type: 'select', lookup: 'catalogos', required: true },
  ] }] },
  importer: { template: 'formato-carga-vin', keyOf: v => String(v['vin']), guides: CATALOGO_GUIA, columns: [
    { key: 'vin', title: 'VIN', type: 'code', required: true, fixed: true, maxLength: 17, help: '17 caracteres, sin I, O ni Q.', example: 'JTDBR32E720123456' },
    { key: 'catalogoId', title: 'ID segmento', aliases: ['ID catálogo'], type: 'integer', lookup: 'catalogos', required: true, help: 'ID de la lista Segmentos.', example: 1 },
  ] },
};
