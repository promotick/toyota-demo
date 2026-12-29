import { ColumnDef, ResourceDef } from '../../shared/resource/resource.model';

type States = NonNullable<ColumnDef['states']>;
const DISPONIBLE = { label: 'Disponible', tone: 'success', icon: 's:check-circle' } as const; const ANULADO = { label: 'Anulado', tone: 'danger', icon: 's:close-circle' } as const;
const POR_AGOTARSE = { label: 'Por agotarse', tone: 'warning', icon: 's:danger-triangle' } as const;
const UN_USO: States = { disponible: DISPONIBLE, canjeado: { label: 'Canjeado', tone: 'info', icon: 's:ticket-sale' }, anulado: ANULADO };
const VARIOS_USOS: States = { disponible: DISPONIBLE, 'por-agotarse': POR_AGOTARSE, agotado: { label: 'Agotado', tone: 'neutral', icon: 's:close-circle' }, anulado: ANULADO };
/** De todos los cupones de un beneficio. */
const RESERVA: States = { disponible: DISPONIBLE, 'por-agotarse': POR_AGOTARSE, agotado: { label: 'Sin stock', tone: 'warning', icon: 's:box' } };
/** Si el cupón que alguien generó ya se usó. El que valida la marca queda por confirmar hasta que lo informa. */
export const USO: States = {
  usado: { label: 'Usado', tone: 'success', icon: 's:check-circle' }, 'por-usar': { label: 'Por usar', tone: 'info', icon: 's:hourglass' },
  'por-confirmar': { label: 'Por confirmar', tone: 'warning', icon: 's:clock-circle' }, vencido: { label: 'Venció sin uso', tone: 'neutral', icon: 's:close-circle' },
};
const opciones = (s: States) => Object.entries(s).map(([value, x]) => ({ value, label: x.label }));
const MOTIVO: ColumnDef = { id: 'motivo', header: 'Motivo de anulación', hidden: true, optional: true };
/** El Excel con el que entró, con su fecha. */
const LOTE: ColumnDef = { id: 'lote', header: 'Lote', wide: true };
/** Foto del beneficio: solo en pantalla, no en el Excel. */
const IMAGEN: ColumnDef = { id: 'imagen', header: 'Imagen', type: 'image', screenOnly: true };
const BENEFICIO: ColumnDef = { id: 'beneficio', header: 'Beneficio', ref: { module: 'beneficios', id: 'beneficioId' } };

export const REUTILIZABLES: ResourceDef = {
  module: 'reutilizables', titulo: 'Cupones reutilizables', singular: 'cupón', plural: 'cupones', icon: 's:refresh', view: 'table', sort: { id: 'id', desc: true },
  search: { placeholder: 'Código o beneficio', fields: ['codigo', 'beneficio'], global: ['codigo'] },
  card: { title: 'codigo', subtitle: 'beneficio', photo: 'imagen', fields: ['usos', 'limite'], footer: { field: 'disponibilidad', label: '' } },
  cancel: { batch: { field: 'loteId', name: 'lote', across: 'beneficioId', acrossName: 'beneficios', note: 'No se podrán usar ni volver a cargar.' }, when: r => ['disponible', 'por-agotarse'].includes(String(r['disponibilidad'])), reason: 'Solo se anulan cupones disponibles.', note: 'Ya no se podrá usar y el código no se puede volver a cargar. Los canjes hechos se conservan.' },
  columns: [
    { id: 'codigo', header: 'Código', sortable: true, cell: { header: 'Cupón', image: 'imagen', below: ['beneficio'] } }, IMAGEN, { id: 'beneficioId', header: 'ID beneficio', type: 'number', sortable: true, hidden: true }, BENEFICIO,
    { id: 'disponibilidad', header: 'Situación', type: 'state', states: VARIOS_USOS }, { id: 'usos', header: 'Usos', type: 'number', sortable: true, cell: { join: ['limite'], separator: ' de ' } }, { id: 'limite', header: 'Límite de usos', type: 'number' }, { ...LOTE, hidden: true }, MOTIVO,
  ],
  filters: [{ id: 'beneficioId', label: 'Beneficio', type: 'select', lookup: 'beneficios' }, { id: 'disponibilidad', label: 'Situación', type: 'select', options: opciones(VARIOS_USOS) }, { id: 'loteId', label: 'Lote', type: 'select', lookup: 'lotes-reutilizables' }],
  related: [{ module: 'reporte-reutilizables', filter: 'cuponId', title: 'Cupones generados en los últimos 12 meses', months: 12, show: { title: 'participante', detail: 'documento', date: 'fecha' } }],
  // Se cargan por Excel: aquí solo se corrige el límite. El servidor rechaza uno menor que lo ya usado.
  form: {
    when: r => r['disponibilidad'] !== 'anulado',
    sections: [{ title: 'Cupón', fields: [{
      id: 'limite', label: 'Límite de usos', type: 'integer', min: 1, max: 1000000, required: true, wide: true,
      note: (v, { row }) => { const usos = Number(row?.['usos'] ?? 0); const n = Number(v['limite']); if (!row || !n) return null; return n < usos ? { text: `Ya se usó ${usos} veces: no puede ser menor.`, warn: true } : { text: `Ya se usó ${usos} veces. ${n === usos ? 'Con este límite queda agotado.' : `Quedarán ${n - usos}.`}` }; },
    }] }],
  },
  importer: {
    template: 'formato-carga-beneficios-reutilizables', keyOf: v => String(v['codigo']), guides: [{ label: 'Beneficios', lookup: 'beneficios' }],
    columns: [
      { key: 'beneficioId', title: 'ID beneficio', type: 'integer', lookup: 'beneficios', required: true, fixed: true, help: 'ID del beneficio.', example: 1 },
      { key: 'codigo', title: 'Código', type: 'code', required: true, fixed: true, maxLength: 30, help: 'Letras, números, punto o guion.', example: 'VERANO-20' },
      { key: 'limite', title: 'Límite de usos', type: 'integer', min: 1, required: true, help: 'Cuántos cupones se pueden generar con este código.', example: 100 },
    ],
  },
};

/** Una fila por beneficio. Sus cupones, uno por uno, son el módulo `cupones-unicos`. */
export const PRECARGA: ResourceDef = {
  module: 'precarga', titulo: 'Cupones de un solo uso', singular: 'beneficio', plural: 'beneficios', icon: 's:ticket', view: 'table', sort: { id: 'beneficio', desc: false },
  // La búsqueda global no lo repite: ya encuentra al beneficio y, por código, a cada cupón.
  search: { placeholder: 'Beneficio o marca', fields: ['beneficio', 'marca'], global: [] },
  card: { title: 'beneficio', subtitle: 'marca', photo: 'imagen', fields: ['disponibles', 'canjeados', 'anulados', 'total'], footer: { field: 'situacion', label: '' } },
  shortcuts: [{ module: 'cupones-unicos', label: 'Buscar por código' }],
  columns: [
    IMAGEN, { id: 'beneficio', header: 'Beneficio', sortable: true, cell: { image: 'imagen', below: ['marca'] } }, { id: 'marca', header: 'Marca', sortable: true, ref: { module: 'marcas', id: 'marcaId' } }, { id: 'beneficioId', header: 'ID beneficio', type: 'number', sortable: true, hidden: true },
    { id: 'situacion', header: 'Situación', type: 'state', states: RESERVA }, { id: 'disponibles', header: 'Disponibles', type: 'number', sortable: true }, { id: 'canjeados', header: 'Canjeados', type: 'number', sortable: true }, { id: 'usados', header: 'Usados', type: 'number', sortable: true }, { id: 'anulados', header: 'Anulados', type: 'number', sortable: true }, { id: 'total', header: 'Total', type: 'number', sortable: true },
  ],
  filters: [{ id: 'marcaId', label: 'Marca', type: 'select', lookup: 'marcas' }, { id: 'situacion', label: 'Situación', type: 'select', options: opciones(RESERVA) }],
  related: [{ module: 'cupones-unicos', filter: 'beneficioId', title: 'Cupones' }],
  detail: { groups: [{ title: 'Resumen', icon: 's:ticket', fields: ['disponibles', 'canjeados', 'usados', 'anulados', 'total', 'ficha'] }], extra: [{ id: 'ficha', header: 'Beneficio', ref: { module: 'beneficios', id: 'beneficioId' } }] },
  notices: [{ tone: 'warning', title: 'Sin stock', when: r => r['situacion'] === 'agotado', text: () => 'No queda ningún cupón disponible. Carga más y el beneficio volverá solo.' }],
  hub: { flat: true, photo: 'imagen', status: 'situacion', facts: ['marca'], figures: ['disponibles', 'canjeados', 'usados', 'anulados', 'total'], open: { label: 'Ver beneficio', module: 'beneficios', id: 'beneficioId' }, counts: [], tabs: [{ id: 'cupones', label: 'Cupones', list: { module: 'cupones-unicos', title: 'Cupones', columns: ['codigo', 'situacion', 'participante', 'fechaCanje', 'uso', 'lote'], filter: 'situacion' } }] },
  importer: {
    template: 'formato-carga-cupones', keyOf: v => String(v['codigo']), guides: [{ label: 'Beneficios', lookup: 'beneficios' }],
    columns: [
      { key: 'beneficioId', title: 'ID beneficio', type: 'integer', lookup: 'beneficios', required: true, help: 'ID del beneficio.', example: 1 },
      { key: 'codigo', title: 'Código', type: 'code', required: true, maxLength: 30, help: 'Único: cada código se canjea una vez.', example: 'CUP-000123' },
    ],
  },
};

export const CUPONES_UNICOS: ResourceDef = {
  module: 'cupones-unicos', titulo: 'Códigos de un solo uso', singular: 'cupón', plural: 'cupones', icon: 's:ticket', view: 'table', sort: { id: 'id', desc: true },
  search: { placeholder: 'Código, beneficio o participante', fields: ['codigo', 'beneficio', 'participante', 'documento'], global: ['codigo'] },
  card: { title: 'codigo', subtitle: 'beneficio', photo: 'imagen', fields: ['participante', 'fechaCanje'], footer: { field: 'situacion', label: '' } },
  cancel: { batch: { field: 'loteId', name: 'lote', across: 'beneficioId', acrossName: 'beneficios', note: 'No se podrán usar ni volver a cargar.' }, when: r => r['situacion'] === 'disponible', reason: 'Solo se anulan cupones disponibles.', note: 'Ya no se podrá canjear y el código no se puede volver a cargar.' },
  columns: [
    { id: 'codigo', header: 'Código', sortable: true, cell: { header: 'Cupón', image: 'imagen', below: ['beneficio'] } }, IMAGEN, { id: 'beneficioId', header: 'ID beneficio', type: 'number', sortable: true, hidden: true }, BENEFICIO,
    { id: 'situacion', header: 'Situación', type: 'state', states: UN_USO, cell: { below: ['motivo'] } },
    { id: 'participante', header: 'Lo canjeó', optional: true, ref: { module: 'participantes', id: 'participanteId' }, cell: { below: ['documento'] } }, { id: 'documento', header: 'Nro. documento', hidden: true, optional: true }, { id: 'fechaCanje', header: 'Fecha de canje', type: 'datetime', sortable: true, optional: true },
    { id: 'uso', header: 'Uso', type: 'state', states: USO, optional: true }, { id: 'fechaUso', header: 'Fecha de uso', type: 'date', sortable: true, hidden: true, optional: true }, LOTE, MOTIVO,
  ],
  detail: { groups: [{ title: 'Cupón', icon: 's:ticket', fields: ['beneficio', 'situacion', 'lote', 'motivo'] }, { title: 'Canje', icon: 's:user-rounded', fields: ['participante', 'documento', 'fechaCanje', 'uso', 'fechaUso'] }] },
  filters: [{ id: 'beneficioId', label: 'Beneficio', type: 'select', lookup: 'beneficios' }, { id: 'situacion', label: 'Situación', type: 'select', options: opciones(UN_USO) }, { id: 'uso', label: 'Uso', type: 'select', options: opciones(USO) }, { id: 'loteId', label: 'Lote', type: 'select', lookup: 'lotes-un-solo-uso' }],
};

/** Lo que cada marca informa, normalmente una vez al mes: qué cupones se usaron y cuándo. Solo los que valida la marca; los demás se marcan solos. */
export const USOS: ResourceDef = {
  module: 'usos', titulo: 'Usos informados', singular: 'uso', plural: 'usos', icon: 's:ticket-sale', view: 'table', sort: { id: 'fechaUso', desc: true },
  search: { placeholder: 'Código, beneficio, marca o participante', fields: ['codigo', 'beneficio', 'marca', 'participante', 'documento'], global: [] },
  card: { title: 'codigo', subtitle: 'beneficio', photo: 'imagen', fields: ['marca', 'participante'], footer: { field: 'fechaUso', label: 'Usado', empty: 'Sin fecha' } },
  columns: [
    { id: 'codigo', header: 'Código', sortable: true, cell: { header: 'Cupón', image: 'imagen', below: ['beneficio'] } }, IMAGEN, BENEFICIO, { id: 'marca', header: 'Marca', sortable: true, ref: { module: 'marcas', id: 'marcaId' } },
    { id: 'participante', header: 'Lo usó', optional: true, ref: { module: 'participantes', id: 'participanteId' }, cell: { below: ['documento'] } }, { id: 'documento', header: 'Nro. documento', hidden: true, optional: true },
    { id: 'fechaCanje', header: 'Fecha de canje', type: 'datetime', sortable: true }, { id: 'fechaUso', header: 'Fecha de uso', type: 'date', sortable: true },
  ],
  detail: { groups: [{ title: 'Cupón', icon: 's:ticket', fields: ['beneficio', 'marca', 'fechaCanje', 'fechaUso'] }, { title: 'Participante', icon: 's:user-rounded', fields: ['participante', 'documento'] }] },
  filters: [{ id: 'marcaId', label: 'Marca', type: 'select', lookup: 'marcas' }, { id: 'beneficioId', label: 'Beneficio', type: 'select', lookup: 'beneficios' }, { id: 'periodo', label: 'Fecha de uso', field: 'fechaUso', type: 'daterange' }],
  importer: {
    template: 'formato-usos-de-cupones', keyOf: v => String(v['codigo']), note: 'Para el reporte mensual de cada marca. Los cupones de un validador nuestro no se cargan: se marcan solos.',
    columns: [
      { key: 'codigo', title: 'Código', type: 'code', required: true, fixed: true, maxLength: 30, help: 'El código del cupón que la persona generó.', example: 'CUP-000123' },
      { key: 'fechaUso', title: 'Fecha de uso', type: 'date', required: true, help: 'AAAA-MM-DD o dd/mm/aaaa. Cuándo se usó en la marca.', example: '2026-11-15' },
    ],
  },
};
