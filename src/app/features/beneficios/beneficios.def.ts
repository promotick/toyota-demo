import { ResourceDef } from '../../shared/resource/resource.model';
import { labelNote, priceNote, regularNote } from './oferta';
import { OCULTO_POR_MARCA, POR_MARCA } from './visibilidad';
import { FOTO, TARJETA } from '../image-specs';

export const TIPOS_BENEFICIO = [
  { value: 'porcentaje', label: 'Porcentaje de descuento' }, { value: 'monto', label: 'Monto de descuento' },
  { value: '2x1', label: '2x1' }, { value: '3x2', label: '3x2' }, { value: 'regalo', label: 'Gratis o regalo' }, { value: 'precio', label: 'Precio especial' },
] as const;
export const TIPOS_CANJE = [
  { value: 'codigo', label: 'Código en caja' }, { value: 'qr', label: 'Código QR' }, { value: 'web', label: 'Compra en la web' },
] as const;
/** Dónde se usa el beneficio. De aquí salen los departamentos en los que aparece: no se escriben a mano. */
export const DONDE = [
  { value: 'locales', label: 'En locales', hint: 'La persona va a un local de la marca.' }, { value: 'linea', label: 'En línea', hint: 'Se compra por internet, sin ir a un local.' }, { value: 'ambos', label: 'En ambos', hint: 'En sus locales y también por internet.' },
] as const;
const ALCANCE_LINEA = [{ value: 'pais', label: 'Todo el país' }, { value: 'departamentos', label: 'Solo algunos departamentos', hint: 'Por ejemplo, si el envío no llega a todos.' }] as const;
const enLocales = (v: Record<string, unknown>) => v['dondeSeUsa'] === 'locales' || v['dondeSeUsa'] === 'ambos';
const enLinea = (v: Record<string, unknown>) => v['dondeSeUsa'] === 'linea' || v['dondeSeUsa'] === 'ambos';
/** De dónde salen los cupones. La respuesta trae además `precargado` y `reutilizable`. */
export const ORIGEN_CUPON = [
  { value: 'generados', label: 'Se generan solos', hint: 'Cada persona recibe un código nuevo. No tienes que cargar nada.' },
  { value: 'precargados', label: 'Precargados', hint: 'Tú cargas los códigos de la marca y cada uno se usa una vez. Se cargan después, en Precarga de cupones.' },
  { value: 'reutilizables', label: 'Reutilizables', hint: 'Un mismo código para muchas personas, hasta su límite. Se carga después, en Cupones reutilizables.' },
] as const;
/** De quién lo valida depende cuándo la persona puede generar otro cupón de la marca. El backend lo aplica. */
export const VALIDADORES = [
  { value: 'marca', label: 'La marca', hint: 'Lo marca en su sistema y nos informa después. La persona puede generar otro cupón de la marca cuando venza.' },
  { value: 'nuestro', label: 'Un validador nuestro', hint: 'Sabemos al momento que se usó. La persona puede generar otro cupón de la marca enseguida.' },
] as const;
const seCanjea = (v: Record<string, unknown>) => v['canjeable'] === true;
const SIN_CANJE = 'No está disponible para canje.';
export const VIGENCIAS = [{ value: 'horas', label: 'Horas' }, { value: 'dias', label: 'Días' }] as const;
export const FRECUENCIAS = [
  { value: 'unica', label: 'Una sola vez' }, { value: 'dias', label: 'Cada ciertos días' }, { value: 'semanas', label: 'Cada ciertas semanas' }, { value: 'meses', label: 'Cada ciertos meses' },
] as const;
/** En qué momento está la campaña, solo por sus fechas: un beneficio inactivo también la tiene. */
export const CAMPANIA = {
  programada: { label: 'Programada', tone: 'info', icon: 's:hourglass' }, vigente: { label: 'Vigente', tone: 'success', icon: 's:calendar' },
  'por-vencer': { label: 'Por vencer', tone: 'warning', icon: 's:clock-circle' }, vencida: { label: 'Vencida', tone: 'neutral', icon: 's:close-circle' },
} as const;
const conValor = (v: Record<string, unknown>) => v['tipoBeneficio'] === 'porcentaje' || v['tipoBeneficio'] === 'monto';

export const BENEFICIOS: ResourceDef = {
  module: 'beneficios', titulo: 'Beneficios', singular: 'beneficio', plural: 'beneficios', nuevo: 'Nuevo beneficio', icon: 's:gift',
  view: 'cards', toggle: true, sort: { id: 'id', desc: true },
  search: { placeholder: 'Título, subtítulo, marca o categoría', fields: ['titulo', 'subtitulo', 'marca', 'categoria'] },
  card: { title: 'titulo', subtitle: 'marca', image: 'imagen', meta: 'etiqueta', metaLabel: '', fields: ['categoria', 'catalogo'], footer: { field: 'finCampania', state: 'campania', label: 'Hasta', empty: 'Sin fecha de fin' } },
  columns: [
    { id: 'id', header: 'ID', type: 'number', sortable: true },
    { id: 'imagen', header: 'Imagen', type: 'image' },
    { id: 'titulo', header: 'Título', sortable: true, cell: { header: 'Beneficio', image: 'imagen', below: ['marca'] } },
    { id: 'marca', header: 'Marca', sortable: true, ref: { module: 'marcas', id: 'marcaId' } },
    { id: 'categoria', header: 'Categoría', sortable: true, ref: { module: 'categorias', id: 'categoriaId' }, cell: { header: 'Categoría y segmento', below: ['catalogo'] } },
    { id: 'catalogo', header: 'Segmento', ref: { module: 'catalogos', id: 'catalogoId' } },
    { id: 'tipoBeneficioTexto', header: 'Tipo de beneficio', hidden: true },
    { id: 'etiqueta', header: 'Etiqueta', cell: { below: ['precio'] } },
    { id: 'valor', header: 'Valor', hidden: true, optional: true },
    { id: 'precio', header: 'Precio', empty: 'Sin precio' },
    { id: 'campania', header: 'Situación', type: 'state', states: CAMPANIA },
    { id: 'inicioCampania', header: 'Inicio de campaña', type: 'date', sortable: true, cell: { header: 'Campaña', join: ['finCampania'], separator: ' – ', below: ['campania'] } },
    { id: 'finCampania', header: 'Fin de campaña', type: 'date', sortable: true, empty: 'Sin fecha de fin' },
    { id: 'subtitulo', header: 'Subtítulo', hidden: true },
    { id: 'dondeSeUsa', header: 'Dónde se usa', type: 'state', states: { locales: { label: 'En locales', tone: 'neutral', icon: 's:shop-2' }, linea: { label: 'En línea', tone: 'info', icon: 's:global' }, ambos: { label: 'En locales y en línea', tone: 'info', icon: 's:global' } }, hidden: true },
    { id: 'departamentos', header: 'Departamentos donde aparece', type: 'list', empty: 'Ninguno', hidden: true },
    { id: 'subvencionado', header: '¿Subvencionado?', type: 'boolean', hidden: true },
    { id: 'canjeable', header: '¿Canjeable?', type: 'boolean', hidden: true },
    { id: 'precargado', header: 'Cupones precargados', type: 'boolean', hidden: true },
    { id: 'reutilizable', header: 'Cupones reutilizables', type: 'boolean', hidden: true },
    { id: 'tipoCanjeTexto', header: 'Tipo de canje', hidden: true },
    { id: 'validadorTexto', header: 'Quién valida el cupón', hidden: true, optional: true }, { id: 'vigenciaTexto', header: 'Vigencia del cupón', hidden: true, optional: true },
    { id: 'especial', header: '¿Especial?', type: 'boolean', hidden: true }, { id: 'precioRegular', header: 'Precio regular', type: 'money', hidden: true }, { id: 'precioDescuento', header: 'Precio con descuento', type: 'money', hidden: true },
    { id: 'locales', header: 'Locales que participan', type: 'list', hidden: true, optional: true },
    { id: 'faltantes', header: 'Datos por completar', type: 'list', hidden: true },
    { id: 'sinStock', header: '¿Sin stock?', type: 'boolean', hidden: true },
    { id: 'marcaInactiva', header: 'Marca inactiva', type: 'boolean', hidden: true },
  ],
  hiddenBy: POR_MARCA,
  pending: { when: r => !!r['sinStock'], look: { tone: 'warning', icon: 's:box', text: 'Sin stock' } },
  notices: [OCULTO_POR_MARCA, { tone: 'warning', title: 'Sin stock', when: r => !!r['sinStock'], text: r => (r['reutilizable'] ? 'Sus cupones reutilizables llegaron a su límite. Súbelo o carga otro código y volverá solo.' : 'No le quedan cupones de un solo uso. Carga más y volverá solo.') }, { tone: 'warning', title: 'Sin locales activos', when: r => !!r['sinLocales'], text: r => (r['dondeSeUsa'] === 'ambos' ? 'Solo se puede usar en línea. Activa uno de sus locales o cambia dónde se usa.' : 'No aparece al filtrar por departamento. Activa uno de sus locales o cambia dónde se usa.') }, { tone: 'warning', title: 'Revisa el precio', when: r => !!r['precioSugerido'], text: r => `No coincide con el descuento: saldría ${String(r['precioSugerido']).replace(' ', '\u00a0')}.` }, { tone: 'info', title: 'Faltan datos por completar', when: r => Array.isArray(r['faltantes']) && r['faltantes'].length > 0, text: r => `${(r['faltantes'] as string[]).join(', ')}.` }],
  related: [
    { module: 'reutilizables', filter: 'beneficioId', show: { detail: 'disponibilidad' } }, { module: 'cupones-unicos', filter: 'beneficioId', title: 'Cupones de un solo uso', show: { detail: 'situacion' } },
    { module: 'locales', filter: 'beneficioId', title: 'Locales que participan', show: { detail: 'direccion' } },
    { module: 'reporte-canjes', filter: 'beneficioId', title: 'Canjes de los últimos 12 meses', months: 12, show: { title: 'cupon', detail: '', date: 'fecha' } },
  ],
  detail: {
    activity: true,
    groups: [
      { title: 'La oferta', icon: 's:gift', fields: ['etiqueta', 'precio', 'ahorro', 'marca', 'webMarca', 'categoria', 'catalogo', 'especial', 'dondeSeUsa', 'locales', 'departamentos', 'stockTexto', 'tope'] },
      { title: 'Vigencia y canje', icon: 's:calendar', fields: ['campania', 'inicioCampania', 'finCampania', 'canjeable', 'tipoCanjeTexto', 'validadorTexto', 'vigenciaTexto', 'precargado', 'reutilizable'] },
      { title: 'Textos', icon: 's:document', fields: ['subtitulo', 'condiciones', 'indicaciones'] },
      { title: 'Galería', icon: 's:gallery', fields: ['fotos'] },
      { title: 'Datos internos', icon: 's:info-circle', fields: ['id', 'tipoBeneficioTexto', 'valor', 'subvencionado'] },
    ],
    extra: [
      { id: 'ahorro', header: 'Ahorro, en %', type: 'number', optional: true }, { id: 'stockTexto', header: 'Stock' }, { id: 'tope', header: 'Tope del beneficio', type: 'money', empty: 'Sin tope' }, { id: 'webMarca', header: 'Página web de la marca', type: 'link' },
      { id: 'condiciones', header: 'Condiciones', type: 'note' }, { id: 'indicaciones', header: 'Cómo usar mi beneficio', type: 'steps' }, { id: 'fotos', header: 'Fotos adicionales', type: 'photos', optional: true },
    ],
  },
  filters: [
    { id: 'catalogoId', label: 'Segmento', type: 'select', lookup: 'catalogos' },
    { id: 'categoriaId', label: 'Categoría', type: 'select', lookup: 'categorias' },
    { id: 'marcaId', label: 'Marca', type: 'select', lookup: 'marcas' },
    { id: 'estado', label: 'Estado', type: 'select', options: [{ value: '1', label: 'Activo' }, { value: '0', label: 'Inactivo' }] },
    { id: 'situacion', label: 'Situación', type: 'select', options: [{ value: 'programada', label: 'Programada' }, { value: 'vigente', label: 'Vigente' }, { value: 'por-vencer', label: 'Por vencer: 30 días o menos' }, { value: 'vencida', label: 'Vencida' }, { value: 'sin-stock', label: 'Sin stock' }, { value: 'sin-canjes', label: 'Sin canjes en 30 días' }, { value: 'sin-locales', label: 'Sin locales activos' }, { value: 'oculta', label: 'Oculta: marca inactiva' }, { value: 'precio-revisar', label: 'Precio por revisar' }] },
    { id: 'especial', label: 'Especial', type: 'select', options: [{ value: '1', label: 'Solo especiales' }, { value: '0', label: 'Sin los especiales' }] },
    { id: 'departamentoId', label: 'Departamento', type: 'select', lookup: 'localizaciones', field: 'departamentoIds' },
    { id: 'canal', label: 'Dónde se usa', type: 'select', options: [{ value: 'locales', label: 'En locales' }, { value: 'linea', label: 'En línea' }], field: 'canales' },
    { id: 'localId', label: 'Local', type: 'record', module: 'locales', name: ['nombre', 'marca'], field: 'alcance' },
    { id: 'informacion', label: 'Información', type: 'select', options: [{ value: 'incompleta', label: 'Incompleta' }, { value: 'completa', label: 'Completa' }] },
    { id: 'conImagen', label: 'Imagen', type: 'select', options: [{ value: '1', label: 'Con imagen' }, { value: '0', label: 'Sin imagen' }] },
  ],
  downloads: [
    { id: 'precargado', label: 'Descargar cupones precargados', path: r => `/beneficios/descargar-excel-precargado/${r.id}`, when: r => r['precargado'] === true },
    { id: 'reutilizables', label: 'Descargar cupones reutilizables', path: r => `/beneficios/descargar-excel-reutilizables/${r.id}`, when: r => r['reutilizable'] === true },
  ],
  images: { missing: { id: 'conImagen', value: '0' }, suffixes: { imagenDetalle: 'detalle' } },
  complete: {
    filter: { id: 'informacion', value: 'incompleta' },
    note: 'Llena lo que dice «Datos por completar». Las imágenes no van en el Excel: se suben con «Cargar imágenes».',
  },
  form: {
    page: true,
    preview: () => import('./benefit-preview.component').then(m => m.BenefitPreviewComponent),
    duplicate: { clear: ['inicioCampania', 'finCampania'], note: 'Elige las fechas de la nueva campaña y revisa el resto. Los cupones ya cargados no se copian.' },
    sections: [
      { title: 'Información general', step: 'Información', fields: [
        { id: 'titulo', label: 'Título', type: 'text', required: true, maxLength: 80, wide: true },
        { id: 'subtitulo', label: 'Subtítulo', type: 'text', maxLength: 120, wide: true },
        { id: 'catalogoId', label: 'Segmento', type: 'select', lookup: 'catalogos', required: true },
        { id: 'categoriaId', label: 'Categoría', type: 'select', lookup: 'categorias', required: true },
        { id: 'marcaId', label: 'Marca', type: 'select', lookup: 'marcas', required: true },
        { id: 'especial', label: 'Beneficio especial', type: 'switch', hint: 'Sale en «Beneficios especiales para ti».' },
      ] },
      { title: 'Dónde aparece', step: 'Información', fields: [
        { id: 'dondeSeUsa', label: '¿Dónde se usa?', type: 'choice', options: DONDE, required: true, initial: 'locales', wide: true },
        { id: 'localIds', label: 'Locales que participan', type: 'multiselect', lookup: 'locales', dependsOn: 'marcaId', groups: 'Por sus locales aparece en', showIf: enLocales, wide: true, hint: 'Vacío: todos los de la marca.' },
        { id: 'lineaAlcance', label: 'En línea, ¿hasta dónde llega?', type: 'choice', options: ALCANCE_LINEA, required: true, initial: 'pais', showIf: enLinea, wide: true },
        { id: 'lineaDepartamentoIds', label: 'Departamentos en línea', type: 'multiselect', lookup: 'localizaciones', required: true, showIf: v => enLinea(v) && v['lineaAlcance'] === 'departamentos', wide: true },
      ] },
      { title: 'Oferta y precios', step: 'Valor y canje', fields: [
        { id: 'tipoBeneficio', label: 'Tipo de beneficio', type: 'select', options: TIPOS_BENEFICIO, required: true },
        { id: 'valorBeneficio', label: 'Valor del beneficio', type: 'decimal', min: 0.01, required: true, showIf: conValor, idle: 'Solo para porcentaje o monto de descuento.', hint: 'Porcentaje o monto, según el tipo.' },
        { id: 'precioRegular', label: 'Precio regular', type: 'money', min: 0.01, requiredIf: v => v['tipoBeneficio'] === 'precio', note: v => regularNote(v) ?? { text: 'Antes del descuento.' } },
        { id: 'precioDescuento', label: 'Precio con descuento', type: 'money', min: 0, requiredIf: v => v['tipoBeneficio'] === 'precio', showIf: v => v['tipoBeneficio'] !== 'regalo', idle: 'Es gratis: no lleva precio.', note: (v, x) => priceNote(v, x) ?? { text: 'Lo que se paga. Con 0 dice «GRATIS».' } },
        { id: 'tope', label: 'Tope del beneficio', type: 'money', min: 0, hint: 'Descuento máximo por canje. Vacío: sin tope.' },
        { id: 'subvencionado', label: '¿Es subvencionado?', type: 'switch' },
        { id: 'etiquetaTexto', label: 'Texto propio de la etiqueta', type: 'text', maxLength: 14, wide: true, note: labelNote, hint: 'Opcional, hasta 14 caracteres. Reemplaza al automático, ej. Solo hoy.' },
      ] },
      { title: 'Stock', step: 'Valor y canje', fields: [
        { id: 'stock', label: 'Stock', type: 'integer', min: 1, max: 1000000, required: true, showIf: v => v['ilimitado'] !== true, idle: 'No hace falta: es ilimitado.', hint: 'Cuántas veces se puede canjear en total.' },
        { id: 'ilimitado', label: 'Stock ilimitado', type: 'switch' },
      ] },
      { title: 'Canje', step: 'Valor y canje', fields: [
        { id: 'canjeable', label: '¿Disponible para canje?', type: 'switch', initial: true, wide: true, hint: 'Apagado, solo se muestra: no se puede usar.' },
        { id: 'tipoCanje', label: 'Tipo de canje', type: 'select', options: TIPOS_CANJE, required: true, showIf: seCanjea, idle: SIN_CANJE, wide: true, hint: 'Cómo lo usa la persona al comprar.' },
        { id: 'frecuencia', label: 'Frecuencia', type: 'select', options: FRECUENCIAS, required: true, initial: 'unica', showIf: seCanjea, idle: SIN_CANJE, hint: 'Cada cuánto lo puede usar la misma persona.' },
        { id: 'frecuenciaValor', label: 'Se repite cada', type: 'integer', min: 1, max: 365, required: true, showIf: v => seCanjea(v) && !!v['frecuencia'] && v['frecuencia'] !== 'unica', idle: 'Solo si la frecuencia no es única.', hint: 'Cuántos días, semanas o meses.' },
      ] },
      { title: 'Cupones', step: 'Valor y canje', fields: [
        { id: 'origenCupon', label: '¿De dónde salen los cupones?', type: 'choice', options: ORIGEN_CUPON, required: true, initial: 'generados', showIf: seCanjea, idle: SIN_CANJE, wide: true, hint: 'Un beneficio usa un solo tipo de cupón.' },
        { id: 'validador', label: '¿Quién valida el cupón?', type: 'choice', options: VALIDADORES, required: true, initial: 'marca', showIf: seCanjea, idle: SIN_CANJE, wide: true, hint: 'De esto depende cuándo sabemos que se usó.' },
        { id: 'vigenciaCupon', label: 'Vigencia del cupón', type: 'integer', min: 1, max: 720, required: true, initial: 3, initialFrom: 'cuponVigencia', showIf: seCanjea, idle: SIN_CANJE, hint: 'Desde que la persona lo genera.' },
        { id: 'vigenciaUnidad', label: 'Vigencia, unidad', type: 'select', options: VIGENCIAS, required: true, initial: 'horas', initialFrom: 'cuponVigenciaUnidad', showIf: seCanjea, idle: SIN_CANJE, hint: 'Horas o días.' },
      ] },
      { title: 'Campaña', step: 'Campaña y contenido', fields: [
        { id: 'inicioCampania', label: 'Inicio de campaña', type: 'date', required: true },
        { id: 'finCampania', label: 'Fin de campaña', type: 'date', required: true, future: true, after: 'inicioCampania', showIf: v => v['sinFin'] !== true, idle: 'No hace falta: sigue hasta que lo desactives.', hint: 'Último día en que se puede usar.' },
        { id: 'sinFin', label: 'Sin fecha de fin', type: 'switch', hint: 'La webview no mostrará «Válido hasta».', wide: true },
      ] },
      { title: 'Contenido', step: 'Campaña y contenido', fields: [
        { id: 'condiciones', label: 'Condiciones', type: 'textarea', required: true, maxLength: 2000, wide: true },
        { id: 'indicaciones', label: 'Cómo usar mi beneficio', type: 'steps', max: 10, maxLength: 200, wide: true, hint: 'El participante los ve numerados, en este orden.' },
      ] },
      { title: 'Imágenes', step: 'Imágenes', fields: [
        { id: 'imagen', label: 'Imagen del beneficio', type: 'image', space: TARJETA, required: true },
        { id: 'imagenDetalle', label: 'Imagen del detalle', type: 'image', space: FOTO },
        { id: 'fotos', label: 'Fotos adicionales', type: 'gallery', space: FOTO, max: 8, maxLength: 120, wide: true, hint: 'Se muestran después de la imagen del detalle, en este orden.' },
      ] },
    ],
    rules: [
      { field: 'finCampania', message: 'La campaña no puede terminar antes de empezar.', valid: v => !v['inicioCampania'] || String(v['finCampania']) >= String(v['inicioCampania']) },
      { field: 'valorBeneficio', message: 'Un porcentaje va de 0,01 a 100.', valid: v => v['tipoBeneficio'] !== 'porcentaje' || Number(v['valorBeneficio']) <= 100 },
      { field: 'precioDescuento', message: 'Escribe también el precio regular.', valid: v => Number(v['precioRegular']) > 0 },
      { field: 'precioDescuento', message: 'No puede ser mayor que el precio regular.', valid: v => !v['precioRegular'] || Number(v['precioDescuento']) <= Number(v['precioRegular']) },
      { field: 'vigenciaCupon', message: 'En días, como máximo 365.', valid: v => v['vigenciaUnidad'] !== 'dias' || Number(v['vigenciaCupon']) <= 365 },
      { field: 'tipoCanje', message: 'Se usa solo en locales: elige código en caja o código QR.', valid: v => v['tipoCanje'] !== 'web' || v['dondeSeUsa'] !== 'locales' },
      { field: 'tipoCanje', message: 'Se usa solo en línea: elige «Compra en la web».', valid: v => v['tipoCanje'] === 'web' || v['dondeSeUsa'] !== 'linea' },
    ],
  },
  importer: {
    template: 'formato-carga-beneficios',
    note: 'Los beneficios quedan activos apenas se importan. La imagen se carga después, y lo que falte se encuentra con el filtro «Información: Incompleta».',
    pending: { label: 'Ver incompletos', query: { 'f.informacion': 'incompleta' } },
    guides: [{ label: 'Segmentos', lookup: 'catalogos' }, { label: 'Marcas', lookup: 'marcas' }, { label: 'Categorías', lookup: 'categorias' }, { label: 'Departamentos', lookup: 'localizaciones' }],
    keyOf: v => `${v['titulo']}|${v['marcaId']}`,
    columns: [
      { key: 'titulo', title: 'Título', type: 'text', required: true, maxLength: 80, help: 'Nombre del beneficio.', example: '20% en toda la carta' },
      { key: 'subtitulo', title: 'Subtítulo', type: 'text', maxLength: 120, help: 'Texto corto de apoyo.', example: 'De lunes a jueves' },
      { key: 'catalogoId', title: 'ID segmento', aliases: ['ID catálogo'], type: 'integer', lookup: 'catalogos', required: true, help: 'ID de la lista Segmentos.', example: 1 },
      { key: 'categoriaId', title: 'ID categoría', type: 'integer', lookup: 'categorias', required: true, help: 'ID de la lista Categorías.', example: 1 },
      { key: 'marcaId', title: 'ID marca', type: 'integer', lookup: 'marcas', required: true, help: 'ID de la lista Marcas.', example: 1 },
      { key: 'dondeSeUsa', title: 'Dónde se usa', type: 'option', options: DONDE.map(d => d.value), help: 'locales, linea o ambos. Vacío: locales, todos los de la marca.', example: 'ambos' },
      { key: 'lineaDepartamentoIds', title: 'ID departamentos en línea', type: 'text', list: true, lookup: 'localizaciones', help: 'Solo con linea o ambos: hasta dónde llega. Uno o varios de la lista Departamentos, separados por punto y coma. Vacío: todo el país.', example: '15; 7' },
      { key: 'tipoBeneficio', title: 'Tipo beneficio', type: 'option', options: TIPOS_BENEFICIO.map(t => t.value), required: true, help: 'porcentaje, monto, 2x1, 3x2, regalo o precio (precio especial: pide los dos precios).', example: 'porcentaje' },
      { key: 'valorBeneficio', title: 'Valor beneficio', type: 'text', decimal: true, help: 'Obligatorio en porcentaje y monto.', example: 20 },
      { key: 'precioRegular', title: 'Precio regular', type: 'text', decimal: true, min: 0.01, max: 1000000, help: 'En soles, antes del descuento.', example: 80 },
      { key: 'precioDescuento', title: 'Precio con descuento', type: 'text', decimal: true, min: 0, max: 1000000, help: 'En soles, lo que se paga en total. Con 0 se muestra GRATIS.', example: 64 },
      { key: 'etiquetaTexto', title: 'Texto de la etiqueta', type: 'text', maxLength: 14, help: 'Vacío: se arma sola, ej. 20% OFF.', example: '' },
      { key: 'especial', title: 'Especial', type: 'option', options: ['si', 'no'], help: 'si o no. Vacío: no.', example: 'no' },
      { key: 'stock', title: 'Stock', type: 'integer', min: 1, help: 'Vacío: ilimitado.', example: 500 },
      { key: 'validador', title: 'Quién valida el cupón', type: 'option', options: VALIDADORES.map(x => x.value), help: 'marca (lo valida en su sistema) o nuestro (un validador nuestro). Vacío: marca.', example: 'marca' },
      { key: 'vigenciaCupon', title: 'Vigencia del cupón', type: 'integer', min: 1, max: 720, help: 'Cuántas horas o días dura desde que se genera, ej. 2, 3, 12, 24, 48 o 72. Vacío: la inicial del programa.', example: 24 },
      { key: 'vigenciaUnidad', title: 'Unidad de la vigencia', type: 'option', options: VIGENCIAS.map(x => x.value), help: 'horas o dias. Vacío: horas.', example: 'horas' },
      { key: 'inicioCampania', title: 'Inicio campaña', type: 'date', required: true, help: 'AAAA-MM-DD o dd/mm/aaaa.', example: '2027-01-01' },
      { key: 'finCampania', title: 'Fin campaña', type: 'date', help: 'AAAA-MM-DD o dd/mm/aaaa. Vacío: sin fecha de fin, sigue hasta que lo desactives.', example: '2027-03-31' },
      { key: 'condiciones', title: 'Condiciones', type: 'text', maxLength: 2000, later: true, help: 'Vacío: queda por completar.', example: 'Un cupón por persona. No acumulable.' },
      { key: 'indicaciones', title: 'Cómo usar mi beneficio', type: 'text', maxLength: 2000, help: 'Un paso por línea (Alt + Enter), hasta 10.', example: 'Genera tu cupón.\nMuéstralo antes de pagar.' },
    ],
  },
};
