import { ColumnDef, FilterDef, ResourceDef, TotalDef } from '../../shared/resource/resource.model';
import { COLUMNAS_PARTICIPANTE } from '../participantes/participantes.def';

const periodo = (defaultMonths: number, label = 'Periodo', field = 'fecha'): FilterDef => ({ id: 'periodo', label, field, type: 'daterange', defaultMonths });
const SUBVENCION: FilterDef = { id: 'subvencionado', label: 'Subvención', type: 'select', options: [{ value: '1', label: 'Sí' }, { value: '0', label: 'No' }] };
const PROMO: readonly ColumnDef[] = [
  { id: 'identificador', header: 'Código identificador' }, { id: 'segmento', header: 'Segmento' }, { id: 'categoria', header: 'Categoría', sortable: true }, { id: 'marca', header: 'Marca', sortable: true },
];
const FECHA: readonly ColumnDef[] = [{ id: 'fecha', header: 'Fecha', type: 'date', sortable: true }, { id: 'hora', header: 'Hora' }];
/** Lo que se viene a leer va primero, para verlo sin desplazar la tabla; el resto conserva su orden. */
const lead = (ids: readonly string[], columns: readonly ColumnDef[]): readonly ColumnDef[] => [...ids.map(id => columns.find(c => c.id === id)!), ...columns.filter(c => !ids.includes(c.id))];
const count = (label: string): TotalDef => ({ id: 'registros', label, op: 'count' });
const sum = (field: string, label: string, format?: 'money'): TotalDef => ({ id: field, label, op: 'sum', field, format });
const distinct = (id: string, label: string, field: string): TotalDef => ({ id, label, op: 'distinct', field });
const report = (d: Omit<ResourceDef, 'singular' | 'plural' | 'view'> & Partial<ResourceDef>): ResourceDef => ({ singular: 'registro', plural: 'registros', view: 'table', ...d });

export const REPORTES: Record<string, ResourceDef> = {
  'reporte-participantes': report({
    module: 'reporte-participantes', titulo: 'Reporte de participantes', icon: 's:user-check', sort: { id: 'fechaRegistro', desc: true }, search: { placeholder: 'Usuario, nombres o email', fields: ['usuario', 'nombres', 'apellidoPaterno', 'email'] },
    filters: [periodo(3, 'Fecha de registro', 'fechaRegistro')], card: { title: 'nombres', titleExtra: 'apellidoPaterno', subtitle: 'email', fields: ['nroDocumento', 'fechaRegistro', 'visitas', 'canjes'] },
    totals: [count('Participantes registrados'), sum('visitas', 'Visitas acumuladas'), sum('canjes', 'Canjes acumulados')],
    columns: lead(['nombres', 'apellidoPaterno', 'nroDocumento', 'fechaRegistro', 'visitas', 'canjes'], [...COLUMNAS_PARTICIPANTE, { id: 'estadoTexto', header: 'Estado' }]),
  }),
  'reporte-consumos': report({
    module: 'reporte-consumos', titulo: 'Reporte de consumos', icon: 's:bill-list', sort: { id: 'fecha', desc: true }, search: { placeholder: 'Promoción, marca, cupón o código', fields: ['promocion', 'marca', 'cupon', 'identificador'] },
    filters: [periodo(1), SUBVENCION], card: { title: 'promocion', subtitle: 'marca', fields: ['fecha', 'monto', 'descuento', 'total'] },
    totals: [count('Consumos'), sum('monto', 'Monto consumido', 'money'), sum('descuento', 'Descuento otorgado', 'money'), sum('total', 'Total a pagar', 'money')],
    columns: lead(['promocion', 'fecha', 'marca', 'monto', 'descuento', 'total'], [{ id: 'id', header: 'Ítem', type: 'number' }, { id: 'promocion', header: 'Promoción' }, ...PROMO, { id: 'local', header: 'Local de la marca' }, { id: 'promocionId', header: 'Código promoción', type: 'number', hidden: true }, { id: 'cupon', header: 'Código cupón' }, { id: 'dispositivo', header: 'Dispositivo', hidden: true },
      { id: 'monto', header: 'Monto consumido', type: 'money', sortable: true }, { id: 'porcentaje', header: '% descuento', type: 'percent' }, { id: 'descuento', header: 'Monto a descontar', type: 'money' }, { id: 'total', header: 'Total a pagar', type: 'money', sortable: true }, ...FECHA]),
  }),
  'reporte-canjes': report({
    module: 'reporte-canjes', titulo: 'Reporte de canjes', icon: 's:ticket-sale', sort: { id: 'fecha', desc: true }, search: { placeholder: 'Promoción, marca, cupón o código', fields: ['promocion', 'marca', 'cupon', 'identificador'] },
    filters: [periodo(1), SUBVENCION], card: { title: 'promocion', subtitle: 'marca', fields: ['cupon', 'montoCupon'], footer: { field: 'fecha', label: 'Fecha', empty: 'Sin fecha' } },
    totals: [count('Canjes'), sum('montoCupon', 'Monto en cupones', 'money'), distinct('participantes', 'Participantes que canjearon', 'identificador')],
    columns: lead(['promocion', 'fecha', 'marca', 'cupon', 'montoCupon', 'subvencionado'], [{ id: 'id', header: 'Ítem', type: 'number' }, { id: 'promocion', header: 'Promoción' }, ...PROMO, { id: 'promocionId', header: 'Código promoción', type: 'number', hidden: true }, { id: 'dispositivo', header: 'Dispositivo', hidden: true }, { id: 'cupon', header: 'Código cupón' },
      { id: 'subvencionado', header: '¿Subvencionado?', type: 'boolean' }, { id: 'operador', header: 'Operador', hidden: true }, { id: 'montoCupon', header: 'Monto del cupón', type: 'money', sortable: true }, ...FECHA, { id: 'vin', header: 'VIN', module: 'vin' }]),
  }),
  'reporte-visitados': report({
    module: 'reporte-visitados', titulo: 'Beneficios visitados', icon: 's:eye', sort: { id: 'visitas', desc: true }, search: { placeholder: 'Documento, promoción o marca', fields: ['documento', 'promocion', 'marca'] },
    filters: [periodo(1)], card: { title: 'promocion', subtitle: 'marca', fields: ['documento', 'visitas'], footer: { field: 'mes', extra: 'anio', label: 'Visitado en', empty: 'Sin fecha' } },
    totals: [sum('visitas', 'Visitas'), distinct('beneficios', 'Beneficios visitados', 'promocionId'), distinct('participantes', 'Participantes que visitaron', 'documento')],
    columns: lead(['promocion', 'marca', 'documento', 'visitas', 'mes', 'anio'], [{ id: 'documento', header: 'Documento' }, { id: 'vin', header: 'VIN', module: 'vin' }, ...PROMO, { id: 'promocionId', header: 'Código promoción', type: 'number', hidden: true }, { id: 'promocion', header: 'Promoción' }, { id: 'visitas', header: 'Cantidad de visitas', type: 'number', sortable: true }, { id: 'anio', header: 'Año visita' }, { id: 'mes', header: 'Mes visita' }]),
  }),
  'reporte-canjeados': report({
    module: 'reporte-canjeados', titulo: 'Beneficios canjeados', icon: 's:check-circle', sort: { id: 'fecha', desc: true }, search: { placeholder: 'Documento, usuario, beneficio o cupón', fields: ['documento', 'usuario', 'promocion', 'cupon'] },
    filters: [periodo(3)], card: { title: 'promocion', subtitle: 'marca', fields: ['documento', 'cupon'], footer: { field: 'fecha', label: 'Fecha', empty: 'Sin fecha' } },
    totals: [count('Canjes'), distinct('beneficios', 'Beneficios canjeados', 'promocionId'), distinct('participantes', 'Participantes que canjearon', 'documento')],
    columns: lead(['promocion', 'fecha', 'marca', 'documento', 'cupon'], [{ id: 'documento', header: 'Nro. documento' }, { id: 'vin', header: 'VIN', module: 'vin' }, { id: 'usuario', header: 'Usuario' }, { id: 'categoria', header: 'Categoría', sortable: true }, { id: 'marca', header: 'Marca', sortable: true }, { id: 'promocion', header: 'Beneficio' }, { id: 'cupon', header: 'Código de cupón' }, { id: 'fecha', header: 'Fecha de creación', type: 'date', sortable: true }, { id: 'anio', header: 'Año canje' }, { id: 'mes', header: 'Mes canje' }]),
  }),
  'reporte-intentos': report({
    module: 'reporte-intentos', titulo: 'Intentos de ingreso', icon: 's:shield-warning', sort: { id: 'fallidos', desc: true }, search: { placeholder: 'Usuario', fields: ['usuario'] }, card: { title: 'usuario', fields: ['fallidos', 'exitosos'] },
    totals: [count('Usuarios'), sum('fallidos', 'Intentos fallidos'), sum('exitosos', 'Ingresos exitosos')],
    columns: [{ id: 'usuario', header: 'Usuario', sortable: true }, { id: 'fallidos', header: 'Fallidos', type: 'number', sortable: true }, { id: 'exitosos', header: 'Exitosos', type: 'number', sortable: true }],
  }),
  'reporte-visitas': report({
    module: 'reporte-visitas', titulo: 'Reporte de visitas', icon: 's:chart-2', sort: { id: 'fecha', desc: true }, filters: [periodo(1)], search: { placeholder: 'Documento, nombres o email', fields: ['documento', 'nombres', 'apellidos', 'email'] }, card: { title: 'nombres', titleExtra: 'apellidos', subtitle: 'email', fields: ['fecha', 'dispositivo', 'accesos', 'estadoTexto'] },
    totals: [sum('accesos', 'Accesos'), distinct('participantes', 'Participantes que ingresaron', 'documento')],
    columns: lead(['nombres', 'apellidos', 'fecha', 'accesos', 'dispositivo', 'documento'], [{ id: 'documento', header: 'Nro. documento' }, { id: 'vin', header: 'VIN', module: 'vin' }, { id: 'nombres', header: 'Nombres', sortable: true }, { id: 'apellidos', header: 'Apellidos', sortable: true }, { id: 'email', header: 'Email' }, { id: 'dispositivo', header: 'Dispositivo' }, { id: 'estadoTexto', header: 'Estado' }, { id: 'accesos', header: 'Accesos', type: 'number', sortable: true }, { id: 'fecha', header: 'Fecha', type: 'date', sortable: true }]),
  }),
};
