import { ResourceDef } from '../../shared/resource/resource.model';

const ESTADO = { id: 'estado', label: 'Estado', type: 'select' as const, options: [{ value: '1', label: 'Activo' }, { value: '0', label: 'Inactivo' }] };
const CATALOGO_GUIA = [{ label: 'Catálogos', lookup: 'catalogos' as const }];

export const CATEGORIAS: ResourceDef = {
  module: 'categorias', titulo: 'Categorías', singular: 'categoría', plural: 'categorías', nuevo: 'Nueva categoría', icon: 's:tag', view: 'table', toggle: true, sort: { id: 'orden', desc: false },
  search: { placeholder: 'Nombre de la categoría', fields: ['nombre'] }, filters: [{ id: 'catalogoId', label: 'Catálogo', type: 'select', lookup: 'catalogos', field: 'catalogoIds' }, ESTADO],
  card: { title: 'nombre', image: 'imagen', meta: 'orden', fields: [], footer: { field: 'catalogos', empty: 'Sin catálogos' } },
  columns: [
    { id: 'id', header: 'ID', type: 'number', sortable: true }, { id: 'nombre', header: 'Nombre', sortable: true, cell: { header: 'Categoría', image: 'imagen' } }, { id: 'imagen', header: 'Imagen', type: 'image' },
    { id: 'catalogos', header: 'Catálogos', type: 'list', ref: { module: 'catalogos', id: 'catalogoIds' } }, { id: 'beneficios', header: 'Beneficios', type: 'number', sortable: true, count: { module: 'beneficios', filter: 'categoriaId' } }, { id: 'orden', header: 'Orden', type: 'number', sortable: true },
  ],
  related: [{ module: 'beneficios', filter: 'categoriaId' }],
  dependents: [{ module: 'beneficios', filter: 'categoriaId' }],
  endpoints: { list: '/beneficios/categorias/listar-categorias', save: '/beneficios/categorias/guardar-categoria' },
  form: { sections: [{ title: 'Datos de la categoría', fields: [
    { id: 'nombre', label: 'Nombre de categoría', type: 'text', required: true, maxLength: 60 },
    { id: 'orden', label: 'Orden', type: 'integer', min: 1, max: 999, required: true },
    { id: 'catalogoIds', label: 'Catálogos', type: 'multiselect', lookup: 'catalogos', required: true, wide: true, hint: 'Puede estar en varios.' },
    { id: 'imagen', label: 'Imagen', type: 'image' },
  ] }] },
  importer: { template: 'formato-carga-categoria', keyOf: v => String(v['nombre']).toLowerCase(), guides: CATALOGO_GUIA, columns: [
    { key: 'nombre', title: 'Nombre categoría', type: 'text', required: true, maxLength: 60, help: 'Nombre único.', example: 'Gastronomía' },
    { key: 'catalogoId', title: 'ID catálogo', type: 'integer', lookup: 'catalogos', required: true, help: 'ID de la lista Catálogos.', example: 1 },
    { key: 'orden', title: 'Orden', type: 'integer', min: 1, required: true, help: 'Posición en la web.', example: 1 },
  ] },
};

export const MARCAS: ResourceDef = {
  module: 'marcas', titulo: 'Marcas', singular: 'marca', plural: 'marcas', nuevo: 'Nueva marca', icon: 's:shop-2', view: 'table', toggle: true, sort: { id: 'nombre', desc: false },
  search: { placeholder: 'Nombre de la marca', fields: ['nombre'] }, filters: [ESTADO, { id: 'conLogo', label: 'Logo', type: 'select', options: [{ value: '1', label: 'Con logo' }, { value: '0', label: 'Sin logo' }] }],
  card: { title: 'nombre', thumb: 'imagen', meta: 'beneficios', fields: [] },
  columns: [
    { id: 'id', header: 'ID', type: 'number', sortable: true }, { id: 'nombre', header: 'Nombre', sortable: true, cell: { header: 'Marca', image: 'imagen' } },
    { id: 'imagen', header: 'Imagen', type: 'image' }, { id: 'beneficios', header: 'Beneficios', type: 'number', sortable: true, count: { module: 'beneficios', filter: 'marcaId' } },
    { id: 'locales', header: 'Locales', type: 'number', sortable: true, count: { module: 'locales', filter: 'marcaId' } },
  ],
  related: [
    { module: 'locales', filter: 'marcaId', show: { detail: 'direccion' } }, { module: 'beneficios', filter: 'marcaId', show: { detail: 'categoria' } },
    { module: 'reporte-canjes', filter: 'marcaId', title: 'Canjes de los últimos 12 meses', months: 12, show: { title: 'promocion', detail: 'cupon', date: 'fecha', link: { module: 'beneficios', id: 'promocionId' } } },
  ],
  dependents: [{ module: 'beneficios', filter: 'marcaId' }, { module: 'locales', filter: 'marcaId' }],
  endpoints: { save: '/beneficios/marcas/actualizar' },
  form: { sections: [{ title: 'Datos de la marca', fields: [
    { id: 'nombre', label: 'Nombre de marca', type: 'text', required: true, maxLength: 60, wide: true }, { id: 'imagen', label: 'Imagen', type: 'image' },
  ] }] },
  importer: { template: 'formato-carga-marca', keyOf: v => String(v['nombre']).toLowerCase(), columns: [
    { key: 'nombre', title: 'Nombre marca', type: 'text', required: true, maxLength: 60, help: 'Nombre único.', example: 'Café Central' },
  ] },
};

const coord = (max: number) => (v: Record<string, unknown>, k: string) => Math.abs(Number(v[k])) <= max;
export const LOCALES: ResourceDef = {
  module: 'locales', titulo: 'Locales', singular: 'local', plural: 'locales', nuevo: 'Nuevo local', icon: 's:map-point', view: 'table', toggle: true, sort: { id: 'nombre', desc: false },
  search: { placeholder: 'Nombre, dirección o marca', fields: ['nombre', 'direccion', 'marca'] },
  filters: [{ id: 'marcaId', label: 'Marca', type: 'select', lookup: 'marcas' }, ESTADO],
  card: { title: 'nombre', subtitle: 'marca', qualifier: 'marca', fields: [], footer: { field: 'direccion', empty: 'Sin dirección' } },
  columns: [
    { id: 'nombre', header: 'Nombre', sortable: true, cell: { header: 'Local', below: ['marca'] } }, { id: 'marca', header: 'Marca', sortable: true, ref: { module: 'marcas', id: 'marcaId' } }, { id: 'id', header: 'ID', type: 'number', sortable: true }, { id: 'marcaId', header: 'ID marca', type: 'number', hidden: true },
    { id: 'direccion', header: 'Dirección' }, { id: 'latitud', header: 'Latitud', hidden: true }, { id: 'longitud', header: 'Longitud', hidden: true },
  ],
  related: [{ module: 'beneficios', filter: 'marcaId', from: 'marcaId', title: 'Beneficios de la marca', show: { detail: 'categoria' } }],
  endpoints: { save: '/beneficios/locales/actualizar' },
  form: {
    sections: [{ title: 'Datos del local', fields: [
      { id: 'nombre', label: 'Nombre del local', type: 'text', required: true, maxLength: 80 }, { id: 'marcaId', label: 'Marca', type: 'select', lookup: 'marcas', required: true },
      { id: 'direccion', label: 'Dirección', type: 'text', required: true, maxLength: 160, wide: true },
      { id: 'latitud', label: 'Latitud', type: 'text', required: true, pattern: { regex: /^-?\d{1,2}(\.\d{1,8})?$/, message: 'Usa grados con punto decimal, ej. -12.0464.' } },
      { id: 'longitud', label: 'Longitud', type: 'text', required: true, pattern: { regex: /^-?\d{1,3}(\.\d{1,8})?$/, message: 'Usa grados con punto decimal, ej. -77.0428.' } },
    ] }],
    rules: [
      { field: 'latitud', message: 'La latitud va de -90 a 90.', valid: v => coord(90)(v, 'latitud') }, { field: 'longitud', message: 'La longitud va de -180 a 180.', valid: v => coord(180)(v, 'longitud') },
    ],
  },
  importer: { template: 'formato-carga-local', keyOf: v => `${v['marcaId']}|${String(v['nombre']).toLowerCase()}`, guides: [{ label: 'Marcas', lookup: 'marcas' }], columns: [
    { key: 'marcaId', title: 'ID marca', type: 'integer', lookup: 'marcas', required: true, help: 'ID de la lista Marcas.', example: 1 },
    { key: 'nombre', title: 'Nombre local', type: 'text', required: true, maxLength: 80, help: 'Nombre del local.', example: 'Miraflores' },
    { key: 'direccion', title: 'Dirección local', type: 'text', required: true, maxLength: 160, help: 'Calle, número y distrito.', example: 'Av. Larco 123, Miraflores' },
    { key: 'latitud', title: 'Latitud', type: 'text', decimal: true, min: -90, max: 90, required: true, help: 'Grados con punto decimal.', example: '-12.1211' },
    { key: 'longitud', title: 'Longitud', type: 'text', decimal: true, min: -180, max: 180, required: true, help: 'Grados con punto decimal.', example: '-77.0297' },
  ] },
};

export const EVENTOS: ResourceDef = {
  module: 'eventos', titulo: 'Eventos', singular: 'evento', plural: 'eventos', nuevo: 'Nuevo evento', icon: 's:calendar', view: 'cards', toggle: true, sort: { id: 'fechaHora', desc: true },
  search: { placeholder: 'Título o descripción', fields: ['titulo', 'descripcion'] }, filters: [ESTADO],
  card: { title: 'titulo', subtitle: 'fechaHora', image: 'imagen', fields: [], footer: { field: 'enlace', empty: 'Sin link de inscripción' } },
  columns: [
    { id: 'id', header: 'ID', type: 'number', sortable: true }, { id: 'imagen', header: 'Imagen', type: 'image' }, { id: 'titulo', header: 'Título', sortable: true, cell: { header: 'Evento', image: 'imagen' } }, { id: 'descripcion', header: 'Descripción', hidden: true },
    { id: 'fechaHora', header: 'Fecha y hora', type: 'datetime', sortable: true }, { id: 'enlace', header: 'Inscripción', type: 'link' },
  ],
  endpoints: { save: '/beneficios/eventos/actualizar' },
  form: { sections: [{ title: 'Datos del evento', fields: [
    { id: 'titulo', label: 'Título', type: 'text', required: true, maxLength: 80, wide: true }, { id: 'descripcion', label: 'Descripción', type: 'textarea', required: true, maxLength: 1000, wide: true },
    { id: 'fechaHora', label: 'Fecha y hora del evento', type: 'datetime', required: true, wide: true }, { id: 'enlace', label: 'Link de inscripción', type: 'url', maxLength: 300, wide: true },
    { id: 'imagen', label: 'Imagen del evento', type: 'image', required: true },
  ] }] },
  importer: { template: 'formato-carga-evento', keyOf: v => `${v['titulo']}|${v['fecha']}`, columns: [
    { key: 'titulo', title: 'Título', type: 'text', required: true, maxLength: 80, help: 'Nombre del evento.', example: 'Ruta gastronómica' },
    { key: 'descripcion', title: 'Descripción', type: 'text', required: true, maxLength: 1000, help: 'De qué trata.', example: 'Recorrido con cata y cena.' },
    { key: 'fecha', title: 'Fecha', type: 'date', required: true, help: 'AAAA-MM-DD o dd/mm/aaaa.', example: '2027-02-14' },
    { key: 'hora', title: 'Hora', type: 'text', required: true, maxLength: 5, help: 'hh:mm en 24 horas.', example: '19:30' },
    { key: 'enlace', title: 'Link de inscripción', type: 'text', maxLength: 300, help: 'Dirección https://', example: 'https://ejemplo.com/evento' },
  ] },
};

export const VIN: ResourceDef = {
  module: 'vin', titulo: 'VIN', singular: 'VIN', plural: 'VIN', nuevo: 'Nuevo VIN', icon: 's:qr-code', view: 'table', toggle: true, sort: { id: 'id', desc: true },
  search: { placeholder: 'VIN', fields: ['vin'] }, filters: [{ id: 'catalogoId', label: 'Catálogo', type: 'select', lookup: 'catalogos' }, ESTADO],
  card: { title: 'vin', subtitle: 'catalogo', fields: [] },
  columns: [
    { id: 'id', header: 'ID', type: 'number', sortable: true }, { id: 'vin', header: 'VIN', sortable: true }, { id: 'catalogo', header: 'Catálogo', ref: { module: 'catalogos', id: 'catalogoId' } }, { id: 'catalogoId', header: 'ID catálogo', type: 'number', hidden: true },
  ],
  related: [{ module: 'participantes', filter: 'vinId', title: 'Participante que lo usa' }],
  endpoints: { save: '/administracion/vin/actualizar' },
  form: { sections: [{ title: 'Datos del vehículo', fields: [
    { id: 'vin', label: 'VIN', type: 'text', required: true, maxLength: 17, lockedOnEdit: true, hint: '17 caracteres, sin I, O ni Q.', pattern: { regex: /^[A-HJ-NPR-Z0-9]{17}$/, message: 'Escribe los 17 caracteres en mayúsculas, sin I, O ni Q.' } },
    { id: 'catalogoId', label: 'Catálogo', type: 'select', lookup: 'catalogos', required: true },
  ] }] },
  importer: { template: 'formato-carga-vin', keyOf: v => String(v['vin']), guides: CATALOGO_GUIA, columns: [
    { key: 'vin', title: 'VIN', type: 'code', required: true, maxLength: 17, help: '17 caracteres, sin I, O ni Q.', example: 'JTDBR32E720123456' },
    { key: 'catalogoId', title: 'ID catálogo', type: 'integer', lookup: 'catalogos', required: true, help: 'ID de la lista Catálogos.', example: 1 },
  ] },
};
