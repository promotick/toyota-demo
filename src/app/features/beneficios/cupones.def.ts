import { ColumnDef, ResourceDef } from '../../shared/resource/resource.model';

const DISPONIBLE = { label: 'Disponible', tone: 'success', icon: 's:check-circle' } as const; const VENCIDO = { label: 'Vencido', tone: 'neutral', icon: 's:clock-circle' } as const; const ANULADO = { label: 'Anulado', tone: 'danger', icon: 's:close-circle' } as const;
const UN_USO: NonNullable<ColumnDef['states']> = { disponible: DISPONIBLE, canjeado: { label: 'Canjeado', tone: 'info', icon: 's:ticket-sale' }, vencido: VENCIDO, anulado: ANULADO };
const VARIOS_USOS: NonNullable<ColumnDef['states']> = { disponible: DISPONIBLE, 'por-agotarse': { label: 'Por agotarse', tone: 'warning', icon: 's:danger-triangle' }, agotado: { label: 'Agotado', tone: 'neutral', icon: 's:close-circle' }, vencido: VENCIDO, anulado: ANULADO };
const opciones = (s: NonNullable<ColumnDef['states']>) => Object.entries(s).map(([value, x]) => ({ value, label: x.label }));
const MOTIVO: ColumnDef = { id: 'motivo', header: 'Motivo de anulación', hidden: true };

export const REUTILIZABLES: ResourceDef = {
  module: 'reutilizables', titulo: 'Cupones reutilizables', singular: 'cupón', plural: 'cupones', icon: 's:refresh', view: 'table', sort: { id: 'id', desc: true },
  search: { placeholder: 'Código o beneficio', fields: ['codigo', 'beneficio'], global: ['codigo'] },
  card: { title: 'codigo', subtitle: 'beneficio', fields: ['usos', 'limite'], footer: { field: 'vence', state: 'disponibilidad', label: 'Vence', empty: 'Sin vencimiento' } },
  cancel: { when: r => ['disponible', 'por-agotarse'].includes(String(r['disponibilidad'])), reason: 'Solo se anulan cupones disponibles.', note: 'Ya no se podrá usar y el código no se puede volver a cargar. Los canjes hechos se conservan.' },
  columns: [
    { id: 'codigo', header: 'Código', sortable: true, cell: { header: 'Cupón', below: ['beneficio'] } }, { id: 'beneficioId', header: 'ID beneficio', type: 'number', sortable: true, hidden: true }, { id: 'beneficio', header: 'Beneficio', ref: { module: 'beneficios', id: 'beneficioId' } },
    { id: 'disponibilidad', header: 'Situación', type: 'state', states: VARIOS_USOS }, { id: 'usos', header: 'Usos', type: 'number', sortable: true, cell: { join: ['limite'], separator: ' de ' } }, { id: 'limite', header: 'Límite de usos', type: 'number' }, { id: 'vence', header: 'Vence', type: 'date', sortable: true }, MOTIVO,
  ],
  filters: [{ id: 'beneficioId', label: 'Beneficio', type: 'select', lookup: 'beneficios' }, { id: 'disponibilidad', label: 'Situación', type: 'select', options: opciones(VARIOS_USOS) }],
  importer: {
    template: 'formato-carga-beneficios-reutilizables', keyOf: v => String(v['codigo']), guides: [{ label: 'Beneficios', lookup: 'beneficios' }],
    columns: [
      { key: 'beneficioId', title: 'ID beneficio', type: 'integer', lookup: 'beneficios', required: true, help: 'ID del beneficio.', example: 1 },
      { key: 'codigo', title: 'Código', type: 'code', required: true, maxLength: 30, help: 'Letras, números, punto o guion.', example: 'VERANO-20' },
      { key: 'limite', title: 'Límite de usos', type: 'integer', min: 1, required: true, help: 'Cantidad máxima de canjes.', example: 100 },
      { key: 'vence', title: 'Vence', type: 'date', required: true, future: true, help: 'AAAA-MM-DD o dd/mm/aaaa.', example: '2027-03-31' },
    ],
  },
};

export const PRECARGA: ResourceDef = {
  module: 'precarga', titulo: 'Cupones de un solo uso', singular: 'cupón', plural: 'cupones', icon: 's:ticket', view: 'table', sort: { id: 'id', desc: true },
  search: { placeholder: 'Código o beneficio', fields: ['codigo', 'beneficio'], global: ['codigo'] },
  card: { title: 'codigo', subtitle: 'beneficio', fields: [], footer: { field: 'vence', state: 'situacion', label: 'Vence', empty: 'Sin vencimiento' } },
  cancel: { when: r => r['situacion'] === 'disponible', reason: 'Solo se anulan cupones disponibles.', note: 'Ya no se podrá canjear y el código no se puede volver a cargar.' },
  columns: [
    { id: 'codigo', header: 'Código', sortable: true, cell: { header: 'Cupón', below: ['beneficio'] } }, { id: 'beneficioId', header: 'ID beneficio', type: 'number', sortable: true, hidden: true }, { id: 'beneficio', header: 'Beneficio', ref: { module: 'beneficios', id: 'beneficioId' } },
    { id: 'situacion', header: 'Situación', type: 'state', states: UN_USO }, { id: 'vence', header: 'Vence', type: 'date', sortable: true }, MOTIVO,
  ],
  filters: [{ id: 'beneficioId', label: 'Beneficio', type: 'select', lookup: 'beneficios' }, { id: 'situacion', label: 'Situación', type: 'select', options: opciones(UN_USO) }],
  importer: {
    template: 'formato-carga-cupones', keyOf: v => String(v['codigo']), guides: [{ label: 'Beneficios', lookup: 'beneficios' }],
    columns: [
      { key: 'beneficioId', title: 'ID beneficio', type: 'integer', lookup: 'beneficios', required: true, help: 'ID del beneficio.', example: 1 },
      { key: 'codigo', title: 'Código', type: 'code', required: true, maxLength: 30, help: 'Único: cada código se canjea una vez.', example: 'CUP-000123' },
      { key: 'vence', title: 'Vence', type: 'date', required: true, future: true, help: 'AAAA-MM-DD o dd/mm/aaaa.', example: '2027-03-31' },
    ],
  },
};
