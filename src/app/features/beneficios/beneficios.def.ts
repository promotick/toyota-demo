import { ResourceDef } from '../../shared/resource/resource.model';

export const TIPOS_BENEFICIO = [
  { value: 'porcentaje', label: 'Porcentaje de descuento' }, { value: 'monto', label: 'Monto de descuento' },
  { value: '2x1', label: '2x1' }, { value: 'regalo', label: 'Regalo' },
] as const;
export const TIPOS_CANJE = [
  { value: 'codigo', label: 'Código en caja' }, { value: 'qr', label: 'Código QR' }, { value: 'web', label: 'Compra en la web' },
] as const;
export const FRECUENCIAS = [
  { value: 'unica', label: 'Una sola vez' }, { value: 'dias', label: 'Cada ciertos días' }, { value: 'semanas', label: 'Cada ciertas semanas' }, { value: 'meses', label: 'Cada ciertos meses' },
] as const;
const conValor = (v: Record<string, unknown>) => v['tipoBeneficio'] === 'porcentaje' || v['tipoBeneficio'] === 'monto';

export const BENEFICIOS: ResourceDef = {
  module: 'beneficios', titulo: 'Beneficios', singular: 'beneficio', plural: 'beneficios', nuevo: 'Nuevo beneficio', icon: 's:gift',
  view: 'cards', toggle: true, sort: { id: 'id', desc: true },
  search: { placeholder: 'Título, subtítulo, marca o categoría', fields: ['titulo', 'subtitulo', 'marca', 'categoria'] },
  card: { title: 'titulo', subtitle: 'marca', image: 'imagen', meta: 'valor', metaLabel: '', fields: ['categoria', 'catalogo'], footer: { field: 'finCampania', label: 'Fin de campaña', empty: 'Sin fecha' } },
  columns: [
    { id: 'id', header: 'ID', type: 'number', sortable: true },
    { id: 'imagen', header: 'Imagen', type: 'image' },
    { id: 'titulo', header: 'Título', sortable: true },
    { id: 'marca', header: 'Marca', sortable: true },
    { id: 'categoria', header: 'Categoría', sortable: true },
    { id: 'catalogo', header: 'Catálogo' },
    { id: 'tipoBeneficioTexto', header: 'Tipo de beneficio' },
    { id: 'valor', header: 'Valor' },
    { id: 'inicioCampania', header: 'Inicio de campaña', type: 'date', sortable: true },
    { id: 'finCampania', header: 'Fin de campaña', type: 'date', sortable: true },
    { id: 'subtitulo', header: 'Subtítulo', hidden: true },
    { id: 'localizacion', header: 'Localización', type: 'list', hidden: true },
    { id: 'subvencionado', header: '¿Subvencionado?', type: 'boolean', hidden: true },
    { id: 'canjeable', header: '¿Canjeable?', type: 'boolean', hidden: true },
    { id: 'precargado', header: 'Cupones precargados', type: 'boolean', hidden: true },
    { id: 'reutilizable', header: 'Cupones reutilizables', type: 'boolean', hidden: true },
    { id: 'tipoCanjeTexto', header: 'Tipo de canje', hidden: true },
  ],
  detail: {
    activity: true,
    groups: [
      { title: 'La oferta', fields: ['valor', 'marca', 'categoria', 'catalogo', 'localizacion', 'stock', 'tope'] },
      { title: 'Vigencia y canje', fields: ['inicioCampania', 'finCampania', 'canjeable', 'tipoCanjeTexto', 'vigenciaCupon', 'precargado', 'reutilizable'] },
      { title: 'Textos', fields: ['subtitulo', 'beneficios', 'condiciones', 'indicaciones'] },
      { title: 'Datos internos', fields: ['id', 'tipoBeneficioTexto', 'subvencionado'] },
    ],
    extra: [
      { id: 'stock', header: 'Stock', type: 'number', empty: 'Ilimitado' }, { id: 'tope', header: 'Tope del beneficio', type: 'money', empty: 'Sin tope' }, { id: 'vigenciaCupon', header: 'Vigencia del cupón, en días', type: 'number' },
      { id: 'beneficios', header: 'Beneficios', type: 'note' }, { id: 'condiciones', header: 'Condiciones', type: 'note' }, { id: 'indicaciones', header: 'Indicaciones', type: 'note' },
    ],
  },
  filters: [
    { id: 'catalogoId', label: 'Catálogo', type: 'select', lookup: 'catalogos' },
    { id: 'categoriaId', label: 'Categoría', type: 'select', lookup: 'categorias' },
    { id: 'marcaId', label: 'Marca', type: 'select', lookup: 'marcas' },
    { id: 'situacion', label: 'Situación', type: 'select', options: [{ value: 'por-vencer', label: 'Vence en 30 días' }, { value: 'vencida', label: 'Campaña vencida' }, { value: 'sin-canjes', label: 'Sin canjes en 30 días' }] },
  ],
  downloads: [
    { id: 'precargado', label: 'Descargar cupones precargados', path: r => `/beneficios/descargar-excel-precargado/${r.id}`, when: r => r['precargado'] === true },
    { id: 'reutilizables', label: 'Descargar cupones reutilizables', path: r => `/beneficios/descargar-excel-reutilizables/${r.id}`, when: r => r['reutilizable'] === true },
  ],
  form: {
    page: true,
    sections: [
      { title: 'Información general', step: 'Información', fields: [
        { id: 'titulo', label: 'Título', type: 'text', required: true, maxLength: 80, wide: true },
        { id: 'subtitulo', label: 'Subtítulo', type: 'text', maxLength: 120, wide: true },
        { id: 'catalogoId', label: 'Catálogo', type: 'select', lookup: 'catalogos', required: true },
        { id: 'categoriaId', label: 'Categoría', type: 'select', lookup: 'categorias', required: true },
        { id: 'marcaId', label: 'Marca', type: 'select', lookup: 'marcas', required: true },
        { id: 'localizacionIds', label: 'Localización', type: 'multiselect', lookup: 'localizaciones', required: true },
      ] },
      { title: 'Valor y disponibilidad', step: 'Valor y canje', fields: [
        { id: 'tipoBeneficio', label: 'Tipo de beneficio', type: 'select', options: TIPOS_BENEFICIO, required: true },
        { id: 'valorBeneficio', label: 'Valor del beneficio', type: 'decimal', min: 0.01, required: true, showIf: conValor, hint: 'Porcentaje o monto, según el tipo.' },
        { id: 'ilimitado', label: 'Stock ilimitado', type: 'switch' },
        { id: 'stock', label: 'Stock', type: 'integer', min: 1, max: 1000000, required: true, showIf: v => v['ilimitado'] !== true },
        { id: 'subvencionado', label: '¿Es subvencionado?', type: 'switch' },
        { id: 'tope', label: 'Tope del beneficio', type: 'money', min: 0, hint: 'Descuento máximo por canje. Vacío: sin tope.' },
      ] },
      { title: 'Canje', step: 'Valor y canje', fields: [
        { id: 'canjeable', label: '¿Disponible para canje?', type: 'switch', initial: true },
        { id: 'tipoCanje', label: 'Tipo de canje', type: 'select', options: TIPOS_CANJE, required: true, showIf: v => v['canjeable'] === true },
        { id: 'frecuencia', label: 'Frecuencia', type: 'select', options: FRECUENCIAS, required: true, initial: 'unica', showIf: v => v['canjeable'] === true },
        { id: 'frecuenciaValor', label: 'Frecuencia, valor', type: 'integer', min: 1, max: 365, required: true, showIf: v => v['canjeable'] === true && !!v['frecuencia'] && v['frecuencia'] !== 'unica', hint: 'Cada cuántos días, semanas o meses.' },
        { id: 'vigenciaCupon', label: 'Vigencia del cupón', type: 'integer', min: 1, max: 365, required: true, initial: 30, showIf: v => v['canjeable'] === true, hint: 'En días desde el canje.' },
        { id: 'precargado', label: '¿Se precargan cupones?', type: 'switch', showIf: v => v['canjeable'] === true },
        { id: 'reutilizable', label: '¿Se reutilizan cupones?', type: 'switch', showIf: v => v['canjeable'] === true },
      ] },
      { title: 'Campaña', step: 'Campaña y contenido', fields: [
        { id: 'inicioCampania', label: 'Inicio de campaña', type: 'date', required: true },
        { id: 'finCampania', label: 'Fin de campaña', type: 'date', required: true },
      ] },
      { title: 'Contenido', step: 'Campaña y contenido', fields: [
        { id: 'beneficios', label: 'Beneficios', type: 'textarea', required: true, maxLength: 1000, wide: true },
        { id: 'condiciones', label: 'Condiciones', type: 'textarea', required: true, maxLength: 2000, wide: true },
        { id: 'indicaciones', label: 'Indicaciones', type: 'textarea', maxLength: 1000, wide: true },
      ] },
      { title: 'Imágenes', step: 'Imágenes', fields: [
        { id: 'imagen', label: 'Imagen del beneficio', type: 'image', required: true },
        { id: 'imagenDetalle', label: 'Imagen del detalle', type: 'image' },
        { id: 'imagenApp', label: 'Imagen para la app', type: 'image' },
      ] },
    ],
    rules: [
      { field: 'finCampania', message: 'La campaña no puede terminar antes de empezar.', valid: v => !v['inicioCampania'] || String(v['finCampania']) >= String(v['inicioCampania']) },
      { field: 'valorBeneficio', message: 'Un porcentaje va de 0,01 a 100.', valid: v => v['tipoBeneficio'] !== 'porcentaje' || Number(v['valorBeneficio']) <= 100 },
      { field: 'reutilizable', message: 'Elige cupones precargados o reutilizables, no ambos.', valid: v => !(v['reutilizable'] === true && v['precargado'] === true) },
    ],
  },
  importer: {
    template: 'formato-carga-beneficios',
    guides: [{ label: 'Catálogos', lookup: 'catalogos' }, { label: 'Marcas', lookup: 'marcas' }, { label: 'Categorías', lookup: 'categorias' }, { label: 'Localizaciones', lookup: 'localizaciones' }],
    keyOf: v => `${v['titulo']}|${v['marcaId']}`,
    columns: [
      { key: 'titulo', title: 'Título', type: 'text', required: true, maxLength: 80, help: 'Nombre del beneficio.', example: '20% en toda la carta' },
      { key: 'subtitulo', title: 'Subtítulo', type: 'text', maxLength: 120, help: 'Texto corto de apoyo.', example: 'De lunes a jueves' },
      { key: 'catalogoId', title: 'ID catálogo', type: 'integer', lookup: 'catalogos', required: true, help: 'ID de la lista Catálogos.', example: 1 },
      { key: 'categoriaId', title: 'ID categoría', type: 'integer', lookup: 'categorias', required: true, help: 'ID de la lista Categorías.', example: 1 },
      { key: 'marcaId', title: 'ID marca', type: 'integer', lookup: 'marcas', required: true, help: 'ID de la lista Marcas.', example: 1 },
      { key: 'localizacionId', title: 'ID localización', type: 'integer', lookup: 'localizaciones', required: true, help: 'ID de la lista Localizaciones.', example: 15 },
      { key: 'tipoBeneficio', title: 'Tipo beneficio', type: 'option', options: TIPOS_BENEFICIO.map(t => t.value), required: true, help: 'porcentaje, monto, 2x1 o regalo.', example: 'porcentaje' },
      { key: 'valorBeneficio', title: 'Valor beneficio', type: 'text', decimal: true, help: 'Obligatorio en porcentaje y monto.', example: 20 },
      { key: 'stock', title: 'Stock', type: 'integer', min: 1, help: 'Vacío: ilimitado.', example: 500 },
      { key: 'inicioCampania', title: 'Inicio campaña', type: 'date', required: true, help: 'AAAA-MM-DD o dd/mm/aaaa.', example: '2027-01-01' },
      { key: 'finCampania', title: 'Fin campaña', type: 'date', required: true, help: 'AAAA-MM-DD o dd/mm/aaaa.', example: '2027-03-31' },
    ],
  },
};
