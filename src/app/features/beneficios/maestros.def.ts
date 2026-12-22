import { FieldDef, ResourceDef } from '../../shared/resource/resource.model';
import { OCULTO_POR_MARCA } from './visibilidad';
import { LOGO_MARCA } from '../image-specs';

const ESTADO = { id: 'estado', label: 'Estado', type: 'select' as const, options: [{ value: '1', label: 'Activo' }, { value: '0', label: 'Inactivo' }] };
const HORARIO_AYUDA = 'Días y horas en 24 h; separa los tramos con punto y coma.';
const CATALOGO_GUIA = [{ label: 'Catálogos', lookup: 'catalogos' as const }];

export const CATEGORIAS: ResourceDef = {
  module: 'categorias', titulo: 'Categorías', singular: 'categoría', plural: 'categorías', nuevo: 'Nueva categoría', icon: 's:tag', view: 'table', toggle: true, sort: { id: 'orden', desc: false },
  search: { placeholder: 'Nombre de la categoría', fields: ['nombre'] }, filters: [{ id: 'catalogoId', label: 'Catálogo', type: 'select', lookup: 'catalogos', field: 'catalogoIds' }, ESTADO],
  card: { title: 'nombre', image: 'imagen', meta: 'orden', fields: [], footer: { field: 'catalogos', empty: 'Sin catálogos' } },
  columns: [
    { id: 'id', header: 'ID', type: 'number', sortable: true }, { id: 'nombre', header: 'Nombre', sortable: true, cell: { header: 'Categoría', image: 'imagen' } }, { id: 'imagen', header: 'Imagen', type: 'image' },
    { id: 'catalogos', header: 'Catálogos', type: 'list', ref: { module: 'catalogos', id: 'catalogoIds' } }, { id: 'beneficios', header: 'Beneficios', type: 'number', sortable: true, count: { module: 'beneficios', filter: 'categoriaId' } }, { id: 'orden', header: 'Orden', type: 'number', sortable: true },
  ],
  related: [{ module: 'beneficios', filter: 'categoriaId' }, { module: 'marcas', filter: 'categoriaId', show: { detail: '' } }],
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

/** Personas de la marca o del local. Las dos marcas dicen a quién le llegan los correos de canjes y de liquidaciones. */
const CONTACTO: readonly FieldDef[] = [
  { id: 'nombre', label: 'Nombre del contacto', type: 'text', required: true, maxLength: 80 }, { id: 'cargo', label: 'Cargo', type: 'text', required: true, maxLength: 60 },
  { id: 'telefono', label: 'Teléfono', type: 'phone', required: true }, { id: 'correo', label: 'Correo', type: 'email', required: true, maxLength: 120 },
  { id: 'canjes', label: 'Enviar información de canjes a este correo', short: 'Canjes', type: 'switch', wide: true }, { id: 'liquidaciones', label: 'Enviar información de liquidaciones a este correo', short: 'Liquidaciones', type: 'switch', wide: true },
];
/** El RUC tiene 11 dígitos y empieza según el tipo de contribuyente. */
const RUC = /^(10|15|16|17|20)\d{9}$/;
const DOCUMENTO = [{ value: 'ruc', label: 'RUC' }, { value: 'otro', label: 'Documento de otro país' }] as const;

export const MARCAS: ResourceDef = {
  module: 'marcas', titulo: 'Marcas', singular: 'marca', plural: 'marcas', nuevo: 'Nueva marca', icon: 's:shop-2', view: 'table', toggle: true, sort: { id: 'nombre', desc: false },
  search: { placeholder: 'Marca, razón social o RUC', fields: ['nombre', 'razonSocial', 'numeroDocumento'] }, filters: [{ id: 'categoriaId', label: 'Categoría', type: 'select', lookup: 'categorias' }, ESTADO, { id: 'conLogo', label: 'Logo', type: 'select', options: [{ value: '1', label: 'Con logo' }, { value: '0', label: 'Sin logo' }] }],
  card: { title: 'nombre', subtitle: 'categoria', thumb: 'imagen', fields: ['locales', 'beneficios'], footer: { status: true, field: 'departamentos', empty: 'Sin locales activos' } },
  columns: [
    { id: 'id', header: 'ID', type: 'number', sortable: true }, { id: 'nombre', header: 'Nombre', sortable: true, cell: { header: 'Marca', image: 'imagen' } },
    { id: 'imagen', header: 'Imagen', type: 'image' }, { id: 'categoria', header: 'Categoría', sortable: true, ref: { module: 'categorias', id: 'categoriaId' } }, { id: 'web', header: 'Página web', type: 'link' }, { id: 'orden', header: 'Orden', type: 'number', sortable: true, empty: 'Al final' }, { id: 'beneficios', header: 'Beneficios', type: 'number', sortable: true, count: { module: 'beneficios', filter: 'marcaId' } },
    { id: 'locales', header: 'Locales', type: 'number', sortable: true, count: { module: 'locales', filter: 'marcaId' } },
    { id: 'departamentos', header: 'Departamentos con locales', type: 'list', hidden: true }, { id: 'horarioTexto', header: 'Horario de la marca', hidden: true, empty: 'Sin horario' },
    { id: 'razonSocial', header: 'Razón social', hidden: true, sortable: true }, { id: 'tipoDocumentoTexto', header: 'Tipo de identificación fiscal', hidden: true }, { id: 'numeroDocumento', header: 'N.º de identificación fiscal', hidden: true },
  ],
  detail: {
    groups: [
      { title: 'Datos', icon: 's:shop-2', section: 'datos', fields: ['id', 'categoria', 'web', 'orden', 'departamentos'] },
      { title: 'Datos fiscales', icon: 's:document', section: 'fiscal', fields: ['razonSocial', 'tipoDocumentoTexto', 'numeroDocumento'] },
      { title: 'Horario', icon: 's:clock-circle', section: 'horario', fields: ['horarioTexto'] },
      { title: 'Contactos', icon: 's:users-group-rounded', section: 'contactos', fields: ['contactos'] },
    ],
    extra: [{ id: 'contactos', header: 'Contactos', type: 'records' }, { id: 'documento', header: 'Identificación fiscal' }],
  },
  hub: {
    image: 'imagen', facts: ['razonSocial', 'documento'], counts: [{ field: 'locales', tab: 'locales' }, { field: 'beneficios', tab: 'beneficios' }],
    tabs: [
      { id: 'locales', label: 'Locales', list: { module: 'locales', columns: ['nombre', 'direccion', 'horarioTexto', 'telefono'], create: { field: 'marcaId' } } },
      { id: 'beneficios', label: 'Beneficios', list: { module: 'beneficios', columns: ['titulo', 'categoria', 'precio', 'campania'], create: { field: 'marcaId' } } },
      { id: 'horarios', label: 'Horarios y bloqueos', groups: ['Horario'], list: { module: 'bloqueos', columns: ['motivo', 'desde', 'hasta', 'aplicaA', 'situacion'], without: 'Horario', create: { field: 'marcaId', form: () => BLOQUEOS } } },
      { id: 'canjes', label: 'Canjes', list: { module: 'reporte-canjes', columns: ['promocion', 'fecha', 'cupon', 'participante'] } },
    ],
  },
  related: [
    { module: 'locales', filter: 'marcaId', show: { detail: 'direccion' } }, { module: 'beneficios', filter: 'marcaId', show: { detail: 'categoria' } }, { module: 'bloqueos', filter: 'marcaId', show: { detail: 'aplicaA', date: 'desde' } },
    { module: 'reporte-canjes', filter: 'marcaId', title: 'Canjes de los últimos 12 meses', months: 12, show: { title: 'promocion', detail: 'cupon', date: 'fecha', link: { module: 'beneficios', id: 'promocionId' } } },
  ],
  dependents: [{ module: 'beneficios', filter: 'marcaId', hides: true }, { module: 'locales', filter: 'marcaId', hides: true }],
  endpoints: { save: '/beneficios/marcas/actualizar' },
  form: { page: true, sections: [{ id: 'datos', title: 'Información general', step: 'Información', fields: [
    { id: 'nombre', label: 'Nombre de marca', type: 'text', required: true, maxLength: 60, wide: true },
    { id: 'categoriaId', label: 'Categoría', type: 'select', lookup: 'categorias', required: true }, { id: 'orden', label: 'Orden', type: 'integer', min: 1, max: 999, hint: 'La portada muestra las 9 primeras. Vacío: al final.' },
    { id: 'web', label: 'Página web', type: 'url', maxLength: 300, wide: true, hint: 'Se muestra en los beneficios de la marca.' },
    { id: 'imagen', label: 'Imagen', type: 'image', space: LOGO_MARCA, hint: 'Se muestra en un círculo: deja aire en las esquinas.' },
  ] }, { id: 'fiscal', title: 'Datos fiscales', description: 'La empresa detrás de la marca. Varias marcas pueden tener la misma.', step: 'Datos fiscales', fields: [
    { id: 'tipoDocumento', label: 'Tipo de identificación fiscal', type: 'select', options: DOCUMENTO, required: true, initial: 'ruc' }, { id: 'numeroDocumento', label: 'N.º de identificación fiscal', type: 'text', maxLength: 20 },
    { id: 'razonSocial', label: 'Razón social', type: 'text', maxLength: 120, wide: true, hint: 'Como figura en su registro, ej. Empresa S.A.C.' },
  ] }, { id: 'horario', title: 'Horario', step: 'Horario y contactos', fields: [
    { id: 'horario', label: 'Horario de la marca', type: 'schedule', wide: true, hint: 'Lo usan los locales que no tienen uno propio.' },
  ] }, { id: 'contactos', title: 'Contactos', step: 'Horario y contactos', fields: [
    { id: 'contactos', label: 'Contactos', type: 'list', itemLabel: 'Contacto', max: 10, wide: true, fields: CONTACTO, hint: 'Los avisos que marques incluyen todos los locales de la marca.' },
  ] }],
    rules: [{ field: 'numeroDocumento', message: 'El RUC tiene 11 dígitos y empieza con 10, 15, 16, 17 o 20.', valid: v => v['tipoDocumento'] !== 'ruc' || RUC.test(String(v['numeroDocumento']).trim()) }],
  },
  importer: { template: 'formato-carga-marca', note: 'El logo y los contactos no van en el Excel: se agregan al editar cada marca.', keyOf: v => String(v['nombre']).toLowerCase(), guides: [{ label: 'Categorías', lookup: 'categorias' }], columns: [
    { key: 'nombre', title: 'Nombre marca', type: 'text', required: true, maxLength: 60, help: 'Nombre único.', example: 'Café Central' },
    { key: 'categoriaId', title: 'ID categoría', type: 'integer', lookup: 'categorias', required: true, help: 'ID de la lista Categorías.', example: 2 },
    { key: 'web', title: 'Página web', type: 'text', maxLength: 300, help: 'Dirección https://', example: 'https://ejemplo.com' },
    { key: 'orden', title: 'Orden', type: 'integer', min: 1, help: 'Posición en la portada. Vacío: al final.', example: 1 },
    { key: 'horario', title: 'Horario', type: 'text', maxLength: 200, help: HORARIO_AYUDA, example: 'Lun - Vie: 10:00 - 21:00 · Sáb: 10:00 - 14:00' },
    { key: 'razonSocial', title: 'Razón social', type: 'text', maxLength: 120, help: 'La empresa detrás de la marca.', example: 'Café Central S.A.C.' },
    { key: 'numeroDocumento', title: 'RUC', type: 'text', maxLength: 11, help: '11 dígitos.', example: '20123456789' },
  ] },
};

export const LOCALES: ResourceDef = {
  module: 'locales', titulo: 'Locales', singular: 'local', plural: 'locales', nuevo: 'Nuevo local', icon: 's:map-point', view: 'table', toggle: true, sort: { id: 'nombre', desc: false },
  search: { placeholder: 'Nombre, dirección, distrito o marca', fields: ['nombre', 'direccion', 'zona', 'marca'] },
  filters: [{ id: 'marcaId', label: 'Marca', type: 'select', lookup: 'marcas' }, { id: 'departamentoId', label: 'Departamento', type: 'select', lookup: 'localizaciones' }, ESTADO,
    { id: 'beneficioId', label: 'Beneficio', type: 'record', module: 'beneficios', name: ['titulo'], field: 'beneficioIds' }],
  card: { title: 'nombre', subtitle: 'marca', qualifier: 'marca', thumb: 'marcaImagen', initials: 'marca', fields: ['direccion', 'zona'], footer: { status: true, field: 'telefono', empty: 'Sin teléfono' } },
  columns: [
    { id: 'nombre', header: 'Nombre', sortable: true, cell: { header: 'Local', below: ['marca'] } }, { id: 'marca', header: 'Marca', sortable: true, ref: { module: 'marcas', id: 'marcaId' } }, { id: 'id', header: 'ID', type: 'number', sortable: true }, { id: 'marcaId', header: 'ID marca', type: 'number', hidden: true },
    { id: 'direccion', header: 'Dirección', cell: { below: ['zona'] } }, { id: 'zona', header: 'Zona', sortable: true }, { id: 'horarioTexto', header: 'Horario', empty: 'Sin horario', wide: true },
    { id: 'telefono', header: 'Teléfono', type: 'phone' }, { id: 'correo', header: 'Correo', hidden: true },
    { id: 'departamento', header: 'Departamento', sortable: true, hidden: true }, { id: 'provincia', header: 'Provincia', hidden: true }, { id: 'distrito', header: 'Distrito', hidden: true }, { id: 'ubigeo', header: 'Ubigeo', hidden: true },
    { id: 'latitud', header: 'Latitud', hidden: true }, { id: 'longitud', header: 'Longitud', hidden: true }, { id: 'marcaInactiva', header: 'Marca inactiva', type: 'boolean', hidden: true }, { id: 'marcaImagen', header: 'Logo de la marca', type: 'image', hidden: true, screenOnly: true },
  ],
  hiddenBy: 'marcaInactiva', notices: [OCULTO_POR_MARCA],
  shortcuts: [{ module: 'bloqueos', label: 'Bloqueos' }],
  detail: {
    groups: [
      { title: 'Información general', icon: 's:shop-2', fields: ['id', 'marca', 'telefono', 'correo'] },
      { title: 'Ubicación', icon: 's:map-point', fields: ['zona', 'direccion', 'ubicacion'] },
      { title: 'Horario', icon: 's:clock-circle', fields: ['horarioTexto', 'horarioOrigen'] },
      { title: 'Contactos', icon: 's:users-group-rounded', fields: ['contactos'] },
    ],
    extra: [{ id: 'ubicacion', header: 'Ubicación en el mapa', type: 'map' }, { id: 'horarioOrigen', header: 'Origen' }, { id: 'contactos', header: 'Contactos', type: 'records' }],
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
      ] },
      { title: 'Dirección', step: 'Dirección', fields: [
        { id: 'ubigeo', label: 'Departamento, provincia y distrito', type: 'ubigeo', required: true, wide: true },
        { id: 'direccion', label: 'Dirección completa', type: 'text', required: true, maxLength: 160, wide: true },
        { id: 'ubicacion', label: 'Ubicación en el mapa', type: 'location', centerFrom: 'ubigeo', required: true, wide: true },
      ] },
      { title: 'Horario', step: 'Horario y contactos', fields: [
        { id: 'horarioPropio', label: 'Tiene un horario propio', type: 'switch', wide: true, hint: 'Apagado: usa el horario de la marca.' },
        { id: 'horario', label: 'Horario del local', type: 'schedule', required: true, wide: true, showIf: v => v['horarioPropio'] === true, hint: 'Reemplaza al de la marca.' },
      ] },
      { title: 'Contactos', step: 'Horario y contactos', fields: [
        { id: 'contactos', label: 'Contactos', type: 'list', itemLabel: 'Contacto', max: 10, wide: true, fields: CONTACTO, hint: 'Los avisos que marques son solo de este local.' },
      ] },
    ],
  },
  importer: { template: 'formato-carga-local', keyOf: v => `${v['marcaId']}|${String(v['nombre']).toLowerCase()}`, guides: [{ label: 'Marcas', lookup: 'marcas' }, { label: 'Distritos', lookup: 'distritos' }],
    note: 'Los contactos no van en el Excel: se agregan al editar cada local.',
    columns: [
      { key: 'marcaId', title: 'ID marca', type: 'integer', lookup: 'marcas', required: true, help: 'ID de la lista Marcas.', example: 1 },
      { key: 'nombre', title: 'Nombre local', type: 'text', required: true, maxLength: 80, help: 'Nombre del local.', example: 'Miraflores' },
      { key: 'distritoId', title: 'ID distrito', type: 'integer', lookup: 'distritos', required: true, help: 'ID de la lista Distritos (ubigeo).', example: 150122 },
      { key: 'direccion', title: 'Dirección local', type: 'text', required: true, maxLength: 160, help: 'Calle y número.', example: 'Av. Larco 123' },
      { key: 'latitud', title: 'Latitud', type: 'text', decimal: true, min: -90, max: 90, required: true, help: 'Grados con punto decimal.', example: '-12.1211' },
      { key: 'longitud', title: 'Longitud', type: 'text', decimal: true, min: -180, max: 180, required: true, help: 'Grados con punto decimal.', example: '-77.0297' },
      { key: 'telefono', title: 'Teléfono', type: 'text', maxLength: 20, help: 'Con prefijo si no es de Perú.', example: '+51 987 654 321' },
      { key: 'correo', title: 'Correo', type: 'text', maxLength: 120, help: 'Correo del local.', example: 'miraflores@ejemplo.com' },
      { key: 'horario', title: 'Horario', type: 'text', maxLength: 200, help: `${HORARIO_AYUDA} Vacío: el de la marca.`, example: 'Lun - Dom: 10:00 - 21:00' },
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
  card: { title: 'motivo', subtitle: 'marca', qualifier: 'marca', fields: ['desde'], footer: { status: true, field: 'aplicaA', state: 'situacion', empty: 'Todos los locales' } },
  columns: [
    { id: 'motivo', header: 'Motivo', sortable: true, cell: { below: ['marca'] } }, { id: 'marca', header: 'Marca', sortable: true, ref: { module: 'marcas', id: 'marcaId' } }, { id: 'id', header: 'ID', type: 'number', sortable: true, hidden: true },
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
  importer: { template: 'formato-carga-bloqueos', keyOf: v => `${v['marcaId']}|${v['localId'] ?? ''}|${v['desde']}`, guides: [{ label: 'Marcas', lookup: 'marcas' }, { label: 'Locales', lookup: 'locales' }], columns: [
    { key: 'marcaId', title: 'ID marca', type: 'integer', lookup: 'marcas', required: true, help: 'ID de la lista Marcas.', example: 1 },
    { key: 'localId', title: 'ID local', type: 'integer', lookup: 'locales', help: 'Vacío: todos los locales de la marca.', example: 1 },
    { key: 'desde', title: 'Desde', type: 'date', required: true, help: 'AAAA-MM-DD o dd/mm/aaaa.', example: '2027-05-01' },
    { key: 'hasta', title: 'Hasta', type: 'date', help: 'Vacío: un solo día.', example: '2027-05-01' },
    { key: 'motivo', title: 'Motivo', type: 'text', required: true, maxLength: 80, help: 'Por qué no atiende.', example: 'Feriado' },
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
