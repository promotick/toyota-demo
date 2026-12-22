import { ResourceDef } from '../../shared/resource/resource.model';

const ESTADOS = [{ value: 'disponible', label: 'Disponible' }, { value: 'canjeado', label: 'Canjeado' }, { value: 'vencido', label: 'Vencido' }];

export const REUTILIZABLES: ResourceDef = {
  module: 'reutilizables', titulo: 'Cupones reutilizables', singular: 'cupón', plural: 'cupones', icon: 's:refresh', view: 'table', sort: { id: 'id', desc: true },
  search: { placeholder: 'Código o beneficio', fields: ['codigo', 'beneficio'], global: ['codigo'] },
  card: { title: 'codigo', subtitle: 'beneficio', fields: ['usos', 'limite'], footer: { field: 'vence', label: 'Vence', empty: 'Sin vencimiento' } },
  columns: [
    { id: 'codigo', header: 'Código', sortable: true, cell: { header: 'Cupón', below: ['beneficio'] } }, { id: 'beneficioId', header: 'ID beneficio', type: 'number', sortable: true, hidden: true }, { id: 'beneficio', header: 'Beneficio', ref: { module: 'beneficios', id: 'beneficioId' } },
    { id: 'usos', header: 'Usos', type: 'number', sortable: true, cell: { join: ['limite'], separator: ' de ' } }, { id: 'limite', header: 'Límite de usos', type: 'number' }, { id: 'vence', header: 'Vence', type: 'date', sortable: true },
  ],
  filters: [{ id: 'beneficioId', label: 'Beneficio', type: 'select', lookup: 'beneficios' }, { id: 'disponibilidad', label: 'Disponibilidad', type: 'select', options: [{ value: 'disponible', label: 'Disponible' }, { value: 'por-agotarse', label: 'Por agotarse' }, { value: 'agotado', label: 'Agotado' }, { value: 'vencido', label: 'Vencido' }] }],
  importer: {
    template: 'formato-carga-beneficios-reutilizables', keyOf: v => String(v['codigo']), guides: [{ label: 'Beneficios', lookup: 'beneficios' }],
    columns: [
      { key: 'beneficioId', title: 'ID beneficio', type: 'integer', lookup: 'beneficios', required: true, help: 'ID del beneficio.', example: 1 },
      { key: 'codigo', title: 'Código', type: 'code', required: true, maxLength: 30, help: 'Letras, números, punto o guion.', example: 'VERANO-20' },
      { key: 'limite', title: 'Límite de usos', type: 'integer', min: 1, required: true, help: 'Cantidad máxima de canjes.', example: 100 },
      { key: 'vence', title: 'Vence', type: 'date', required: true, help: 'AAAA-MM-DD o dd/mm/aaaa.', example: '2027-03-31' },
    ],
  },
};

export const PRECARGA: ResourceDef = {
  module: 'precarga', titulo: 'Cupones de un solo uso', singular: 'cupón', plural: 'cupones', icon: 's:ticket', view: 'table', sort: { id: 'id', desc: true },
  search: { placeholder: 'Código o beneficio', fields: ['codigo', 'beneficio'], global: ['codigo'] },
  card: { title: 'codigo', subtitle: 'beneficio', fields: ['situacionTexto', 'vence'] },
  columns: [
    { id: 'codigo', header: 'Código', sortable: true, cell: { header: 'Cupón', below: ['beneficio'] } }, { id: 'beneficioId', header: 'ID beneficio', type: 'number', sortable: true, hidden: true }, { id: 'beneficio', header: 'Beneficio', ref: { module: 'beneficios', id: 'beneficioId' } },
    { id: 'situacionTexto', header: 'Situación' }, { id: 'vence', header: 'Vence', type: 'date', sortable: true },
  ],
  filters: [{ id: 'beneficioId', label: 'Beneficio', type: 'select', lookup: 'beneficios' }, { id: 'situacion', label: 'Situación', type: 'select', options: ESTADOS }],
  importer: {
    template: 'formato-carga-cupones', keyOf: v => String(v['codigo']), guides: [{ label: 'Beneficios', lookup: 'beneficios' }],
    columns: [
      { key: 'beneficioId', title: 'ID beneficio', type: 'integer', lookup: 'beneficios', required: true, help: 'ID del beneficio.', example: 1 },
      { key: 'codigo', title: 'Código', type: 'code', required: true, maxLength: 30, help: 'Único: cada código se canjea una vez.', example: 'CUP-000123' },
      { key: 'vence', title: 'Vence', type: 'date', required: true, help: 'AAAA-MM-DD o dd/mm/aaaa.', example: '2027-03-31' },
    ],
  },
};
