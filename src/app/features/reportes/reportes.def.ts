import { IconName } from '@zonacards/ui/icon';
import { ColumnDef, DetailDef, FilterDef, ResourceDef, TotalDef } from '../../shared/resource/resource.model';
import { COLUMNAS_PARTICIPANTE, PARTICIPANTES } from '../participantes/participantes.def';

const periodo = (defaultMonths: number, label = 'Periodo', field = 'fecha'): FilterDef => ({ id: 'periodo', label, field, type: 'daterange', defaultMonths });
const SUBVENCION: FilterDef = { id: 'subvencionado', label: 'Subvención', type: 'select', options: [{ value: '1', label: 'Sí' }, { value: '0', label: 'No' }] };
/** Un beneficio, una marca o un participante: también llegan por enlace desde su ficha. */
const DE_QUIEN: readonly FilterDef[] = [{ id: 'marcaId', label: 'Marca', type: 'select', lookup: 'marcas' }, { id: 'beneficioId', label: 'Beneficio', type: 'select', lookup: 'beneficios', field: 'promocionId' }];
const PARTICIPANTE: FilterDef = { id: 'participanteId', label: 'Participante', type: 'record', module: 'participantes', name: ['nombres', 'apellidoPaterno'] };
const QUIEN = { module: 'participantes', id: 'participanteId' };
const OFERTA = { module: 'beneficios', id: 'promocionId' };
const MARCA = { module: 'marcas', id: 'marcaId' };
/** Quién es, para leerlo en pantalla. El nombre llega solo si la persona puede ver participantes. */
const nombre = (below: string): ColumnDef => ({ id: 'participante', header: 'Participante', ref: QUIEN, screenOnly: true, cell: { below: [below] } });
/** Foto del beneficio: solo en pantalla, no en el Excel ni en la ficha. */
const IMAGEN: ColumnDef = { id: 'imagen', header: 'Imagen', type: 'image', screenOnly: true };
const PROMO: readonly ColumnDef[] = [
  { id: 'identificador', header: 'Código identificador', hidden: true }, { id: 'segmento', header: 'Segmento', hidden: true }, { id: 'categoria', header: 'Categoría', sortable: true }, { id: 'marca', header: 'Marca', sortable: true, ref: MARCA },
];
const FECHA: readonly ColumnDef[] = [{ id: 'fecha', header: 'Fecha', type: 'date', sortable: true, cell: { header: 'Fecha y hora', join: ['hora'], separator: ' · ' } }, { id: 'hora', header: 'Hora' }];
/** Lo que se viene a leer va primero, para verlo sin desplazar la tabla; el resto conserva su orden. */
const lead = (ids: readonly string[], columns: readonly ColumnDef[]): readonly ColumnDef[] => [...ids.map(id => columns.find(c => c.id === id)!), ...columns.filter(c => !ids.includes(c.id))];
const count = (label: string): TotalDef => ({ id: 'registros', label, op: 'count' });
const sum = (field: string, label: string, format?: 'money'): TotalDef => ({ id: field, label, op: 'sum', field, format });
const distinct = (id: string, label: string, field: string): TotalDef => ({ id, label, op: 'distinct', field });
const report = (d: Omit<ResourceDef, 'singular' | 'plural' | 'view'> & Partial<ResourceDef>, hecho?: readonly [string, IconName]): ResourceDef => ({ singular: 'registro', plural: 'registros', view: 'table', ...(hecho ? { detail: ficha(...hecho, d.columns) } : {}), ...d });

/** Ficha de un reporte: el beneficio, el hecho (canje o visita, con todo lo que no es de los otros dos) y quién fue. */
const DEL_BENEFICIO = ['promocion', 'marca', 'categoria', 'subvencionado']; const DEL_PARTICIPANTE = ['participante', 'nombres', 'apellidos', 'documento', 'identificador', 'segmento', 'usuario', 'email', 'vin', 'estadoTexto'];
const ficha = (title: string, icon: IconName, columns: readonly ColumnDef[]): DetailDef => {
  const has = (ids: readonly string[]) => ids.filter(id => columns.some(c => c.id === id)); const known = new Set(['imagen', ...DEL_BENEFICIO, ...DEL_PARTICIPANTE, ...columns.flatMap(c => c.ref?.id ?? [])]);
  return { groups: [{ title: 'Beneficio', icon: 's:gift', fields: has(DEL_BENEFICIO) }, { title, icon, fields: columns.map(c => c.id).filter(id => !known.has(id) && id !== 'hora').flatMap(id => (id === 'fecha' ? ['fecha', ...has(['hora'])] : [id])) }, { title: 'Participante', icon: 's:user-rounded', fields: has(DEL_PARTICIPANTE) }] };
};

/** Los dos tienen los mismos filtros: al cambiar de vista se siguen viendo los mismos canjes. */
const VISTAS = [{ module: 'reporte-canjes', label: 'Cupones' }, { module: 'reporte-canjeados', label: 'Participantes' }];
export const REPORTES: Record<string, ResourceDef> = {
  'reporte-participantes': report({
    module: 'reporte-participantes', titulo: 'Registros de participantes', icon: 's:user-check', sort: { id: 'fechaRegistro', desc: true }, search: { placeholder: 'Nombre, documento o email', fields: ['nombres', 'apellidoPaterno', 'nroDocumento', 'usuario', 'email'] },
    filters: [periodo(1, 'Fecha de registro', 'fechaRegistro')], card: { title: 'nombres', titleExtra: 'apellidoPaterno', subtitle: 'email', fields: ['nroDocumento', 'fechaRegistro', 'visitas', 'canjes'] },
    totals: [count('Participantes registrados'), sum('visitas', 'Visitas acumuladas'), sum('canjes', 'Canjes acumulados')],
    columns: lead(['nombres', 'apellidoPaterno', 'tipoDocumento', 'nroDocumento', 'fechaRegistro', 'visitas', 'canjes'], [...COLUMNAS_PARTICIPANTE, { id: 'estadoTexto', header: 'Estado' }]), detail: { groups: PARTICIPANTES.detail!.groups },
  }),
  'reporte-canjes': report({
    module: 'reporte-canjes', titulo: 'Canjes', views: VISTAS, icon: 's:ticket-sale', sort: { id: 'fecha', desc: true }, search: { placeholder: 'Promoción, marca, cupón o participante', fields: ['promocion', 'marca', 'cupon', 'identificador', 'participante'], global: ['cupon'] },
    filters: [periodo(1), ...DE_QUIEN, SUBVENCION, PARTICIPANTE], card: { title: 'promocion', subtitle: 'marca', photo: 'imagen', fields: ['cupon', 'montoCupon'], footer: { field: 'fecha', label: 'Fecha', empty: 'Sin fecha' } },
    totals: [count('Canjes'), sum('montoCupon', 'Monto en cupones', 'money'), distinct('participantes', 'Participantes que canjearon', 'identificador')],
    columns: lead(['promocion', 'fecha', 'marca', 'participante', 'cupon', 'montoCupon', 'subvencionado'], [nombre('identificador'), { id: 'id', header: 'Ítem', type: 'number' }, { id: 'promocion', header: 'Promoción', ref: OFERTA, cell: { image: 'imagen', below: ['marca'] } }, IMAGEN, ...PROMO, { id: 'promocionId', header: 'Código promoción', type: 'number', hidden: true }, { id: 'dispositivo', header: 'Dispositivo', hidden: true }, { id: 'cupon', header: 'Código cupón' },
      { id: 'subvencionado', header: '¿Subvencionado?', type: 'boolean' }, { id: 'operador', header: 'Operador', hidden: true }, { id: 'montoCupon', header: 'Monto del cupón', type: 'money', sortable: true }, ...FECHA, { id: 'vin', header: 'VIN', module: 'vin' }]),
  }, ['Canje', 's:ticket-sale']),
  // Una fila por cupón generado, se haya canjeado o no: es lo que baja del límite.
  'reporte-reutilizables': report({
    module: 'reporte-reutilizables', titulo: 'Cupones reutilizables generados', icon: 's:refresh', sort: { id: 'fecha', desc: true }, search: { placeholder: 'Código, beneficio, marca o participante', fields: ['codigo', 'promocion', 'marca', 'documento', 'participante'], global: [] },
    filters: [periodo(1), ...DE_QUIEN, PARTICIPANTE, { id: 'cuponId', label: 'Cupón', type: 'record', module: 'reutilizables', name: ['codigo'] }], card: { title: 'promocion', subtitle: 'marca', photo: 'imagen', fields: ['participante', 'codigo'], footer: { field: 'fecha', label: 'Generado', empty: 'Sin fecha' } },
    totals: [count('Cupones generados'), distinct('beneficios', 'Beneficios', 'promocionId'), distinct('participantes', 'Participantes que generaron', 'identificador')],
    columns: lead(['promocion', 'fecha', 'codigo', 'marca', 'participante', 'documento'], [nombre('identificador'), { id: 'documento', header: 'Nro. documento' }, ...PROMO, { id: 'promocionId', header: 'ID beneficio', type: 'number', hidden: true }, { id: 'promocion', header: 'Beneficio', ref: OFERTA, cell: { image: 'imagen', below: ['marca'] } }, IMAGEN, { id: 'codigo', header: 'Código', ref: { module: 'reutilizables', id: 'cuponId' } }, ...FECHA, { id: 'vin', header: 'VIN', module: 'vin', hidden: true }]),
  }, ['Cupón generado', 's:ticket']),
  'reporte-visitados': report({
    module: 'reporte-visitados', titulo: 'Beneficios visitados', icon: 's:eye', sort: { id: 'visitas', desc: true }, search: { placeholder: 'Participante, promoción o marca', fields: ['documento', 'participante', 'promocion', 'marca'] },
    filters: [periodo(1), ...DE_QUIEN, PARTICIPANTE], card: { title: 'promocion', subtitle: 'marca', photo: 'imagen', fields: ['participante', 'visitas'], footer: { field: 'mes', extra: 'anio', label: 'Visitado en', empty: 'Sin fecha' } },
    totals: [sum('visitas', 'Visitas'), distinct('beneficios', 'Beneficios visitados', 'promocionId'), distinct('participantes', 'Participantes que visitaron', 'documento')],
    columns: lead(['promocion', 'marca', 'participante', 'visitas', 'mes', 'anio'], [nombre('documento'), { id: 'documento', header: 'Documento' }, { id: 'vin', header: 'VIN', module: 'vin' }, ...PROMO, { id: 'promocionId', header: 'Código promoción', type: 'number', hidden: true }, { id: 'promocion', header: 'Promoción', ref: OFERTA, cell: { image: 'imagen', below: ['marca'] } }, IMAGEN, { id: 'visitas', header: 'Cantidad de visitas', type: 'number', sortable: true }, { id: 'anio', header: 'Año visita' }, { id: 'mes', header: 'Mes visita', cell: { header: 'Visitado en', join: ['anio'] } }]),
  }, ['Visitas', 's:eye']),
  'reporte-canjeados': report({
    module: 'reporte-canjeados', titulo: 'Canjes', views: VISTAS, icon: 's:check-circle', sort: { id: 'fecha', desc: true }, search: { placeholder: 'Participante, beneficio o cupón', fields: ['documento', 'participante', 'usuario', 'promocion', 'cupon'] },
    filters: [periodo(1), ...DE_QUIEN, SUBVENCION, PARTICIPANTE], card: { title: 'promocion', subtitle: 'marca', photo: 'imagen', fields: ['participante', 'cupon'], footer: { field: 'fecha', label: 'Fecha', empty: 'Sin fecha' } },
    totals: [count('Canjes'), distinct('beneficios', 'Beneficios canjeados', 'promocionId'), distinct('participantes', 'Participantes que canjearon', 'documento')],
    columns: lead(['promocion', 'fecha', 'marca', 'participante', 'cupon'], [nombre('documento'), { id: 'documento', header: 'Nro. documento' }, { id: 'vin', header: 'VIN', module: 'vin' }, { id: 'usuario', header: 'Usuario', hidden: true }, { id: 'categoria', header: 'Categoría', sortable: true }, { id: 'marca', header: 'Marca', sortable: true, ref: MARCA }, { id: 'promocion', header: 'Beneficio', ref: OFERTA, cell: { image: 'imagen', below: ['marca'] } }, IMAGEN, { id: 'cupon', header: 'Código de cupón' }, { id: 'fecha', header: 'Fecha de creación', type: 'date', sortable: true }, { id: 'anio', header: 'Año canje', hidden: true }, { id: 'mes', header: 'Mes canje', hidden: true }]),
  }, ['Canje', 's:ticket-sale']),
  'reporte-intentos': report({
    module: 'reporte-intentos', titulo: 'Intentos de ingreso', icon: 's:shield-warning', sort: { id: 'fallidos', desc: true }, search: { placeholder: 'Nombre, usuario o documento', fields: ['participante', 'usuario', 'documento'] },
    card: { title: 'participante', initials: 'participante', subtitle: 'usuario', opensRef: true, fields: ['fallidos', 'exitosos'] },
    totals: [count('Usuarios'), sum('fallidos', 'Intentos fallidos'), sum('exitosos', 'Ingresos exitosos')],
    columns: [{ id: 'participante', header: 'Participante', sortable: true, ref: QUIEN, screenOnly: true, empty: 'Usuario no registrado', cell: { below: ['usuario'] } }, { id: 'usuario', header: 'Usuario', sortable: true }, { id: 'documento', header: 'Nro. documento', hidden: true }, { id: 'fallidos', header: 'Fallidos', type: 'number', sortable: true }, { id: 'exitosos', header: 'Exitosos', type: 'number', sortable: true }],
  }),
  'reporte-visitas': report({
    module: 'reporte-visitas', titulo: 'Visitas', icon: 's:chart-2', sort: { id: 'fecha', desc: true }, filters: [periodo(1)], search: { placeholder: 'Documento, nombres o email', fields: ['documento', 'nombres', 'apellidos', 'email'] }, card: { title: 'nombres', titleExtra: 'apellidos', subtitle: 'email', fields: ['fecha', 'dispositivo', 'accesos', 'estadoTexto'] },
    totals: [sum('accesos', 'Accesos'), distinct('participantes', 'Participantes que ingresaron', 'documento')],
    columns: lead(['nombres', 'apellidos', 'fecha', 'accesos', 'dispositivo', 'documento'], [{ id: 'documento', header: 'Nro. documento' }, { id: 'vin', header: 'VIN', module: 'vin' }, { id: 'nombres', header: 'Nombres', sortable: true, ref: QUIEN, cell: { header: 'Participante', join: ['apellidos'], below: ['documento'] } }, { id: 'apellidos', header: 'Apellidos', sortable: true }, { id: 'email', header: 'Email' }, { id: 'dispositivo', header: 'Dispositivo' }, { id: 'estadoTexto', header: 'Estado' }, { id: 'accesos', header: 'Accesos', type: 'number', sortable: true }, { id: 'fecha', header: 'Fecha', type: 'date', sortable: true }]),
  }, ['Visita', 's:eye']),
};
