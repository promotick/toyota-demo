import { IconName } from '@zonacards/ui/icon';
import { ColumnDef, DetailDef, FilterDef, ResourceDef, TotalDef } from '../../shared/resource/resource.model';
import { TIPOS_BENEFICIO } from '../beneficios/beneficios.def';
import { USO } from '../beneficios/cupones.def';
import { EVENTOS, INSCRIPCION } from '../eventos/eventos.def';
import { COLUMNAS_PARTICIPANTE, CON_VIN, PARTICIPANTES } from '../participantes/participantes.def';

const periodo = (defaultMonths: number, label = 'Periodo', field = 'fecha'): FilterDef => ({ id: 'periodo', label, field, type: 'daterange', defaultMonths });
const SUBVENCION: FilterDef = { id: 'subvencionado', label: 'Subvención', type: 'select', options: [{ value: '1', label: 'Sí' }, { value: '0', label: 'No' }] };
const TIPO: FilterDef = { id: 'tipoBeneficio', label: 'Tipo de beneficio', type: 'select', options: TIPOS_BENEFICIO };
const DISPOSITIVO: FilterDef = { id: 'dispositivo', label: 'Dispositivo', type: 'select', options: ['Android', 'iOS', 'Web'].map(x => ({ value: x, label: x })) };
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
  { id: 'segmento', header: 'Segmento', hidden: true }, { id: 'categoria', header: 'Categoría', sortable: true }, { id: 'marca', header: 'Marca', sortable: true, ref: MARCA },
];
const FECHA: readonly ColumnDef[] = [{ id: 'fecha', header: 'Fecha', type: 'date', sortable: true, cell: { header: 'Fecha y hora', join: ['hora'], separator: ' · ' } }, { id: 'hora', header: 'Hora' }];
/** Lo que se viene a leer va primero, para verlo sin desplazar la tabla; el resto conserva su orden. */
const lead = (ids: readonly string[], columns: readonly ColumnDef[]): readonly ColumnDef[] => [...ids.map(id => columns.find(c => c.id === id)!), ...columns.filter(c => !ids.includes(c.id))];
const count = (label: string): TotalDef => ({ id: 'registros', label, op: 'count' });
const sum = (field: string, label: string, format?: 'money'): TotalDef => ({ id: field, label, op: 'sum', field, format });
const distinct = (id: string, label: string, field: string): TotalDef => ({ id, label, op: 'distinct', field });
const report = (d: Omit<ResourceDef, 'singular' | 'plural' | 'view'> & Partial<ResourceDef>, hecho?: readonly [string, IconName]): ResourceDef => ({ singular: 'registro', plural: 'registros', view: 'table', ...(hecho ? { detail: ficha(...hecho, d.columns) } : {}), ...d });

/** Ficha de un reporte: el beneficio, el hecho (canje o visita, con todo lo que no es de los otros dos) y quién fue. */
const DEL_BENEFICIO = ['promocion', 'marca', 'categoria', 'tipoBeneficioTexto', 'subvencionado']; const DEL_PARTICIPANTE = ['participante', 'nombres', 'apellidos', 'documento', 'segmento', 'usuario', 'email', 'vin', 'estadoTexto'];
const ficha = (title: string, icon: IconName, columns: readonly ColumnDef[]): DetailDef => {
  const has = (ids: readonly string[]) => ids.filter(id => columns.some(c => c.id === id)); const known = new Set(['imagen', ...DEL_BENEFICIO, ...DEL_PARTICIPANTE, ...columns.flatMap(c => c.ref?.id ?? [])]);
  return { groups: [{ title: 'Beneficio', icon: 's:gift', fields: has(DEL_BENEFICIO) }, { title, icon, fields: columns.map(c => c.id).filter(id => !known.has(id) && id !== 'hora').flatMap(id => (id === 'fecha' ? ['fecha', ...has(['hora'])] : [id])) }, { title: 'Participante', icon: 's:user-rounded', fields: has(DEL_PARTICIPANTE) }] };
};

type States = NonNullable<ColumnDef['states']>;
/** Por qué conviene escribirle. Sin VIN le falta completar su registro; sin ingresar, dejó de hacerlo o nunca entró. */
const MOTIVO: States = { 'sin-vin': { label: 'Sin VIN', tone: 'warning', icon: 's:hourglass' }, 'sin-ingresar': { label: 'Sin ingresar', tone: 'info', icon: 's:clock-circle' } };
const CONSENTIMIENTO: States = { si: { label: 'Sí', tone: 'success', icon: 's:check-circle' }, no: { label: 'No', tone: 'danger', icon: 's:close-circle' }, 'sin-dato': { label: 'Sin dato', tone: 'neutral', icon: 's:info-circle' } };
const opciones = (s: States) => Object.entries(s).map(([value, x]) => ({ value, label: x.label }));

const DE_EVENTO = (ids: readonly string[]) => EVENTOS.filters!.filter(f => ids.includes(f.id));

export const REPORTES: Record<string, ResourceDef> = {
  'reporte-participantes': report({
    module: 'reporte-participantes', titulo: 'Registros de participantes', icon: 's:user-check', sort: { id: 'fechaRegistro', desc: true }, search: { placeholder: 'Nombre, documento o email', fields: ['nombres', 'apellidoPaterno', 'nroDocumento', 'usuario', 'email'] },
    filters: [periodo(3, 'Fecha de registro', 'fechaRegistro'), CON_VIN], card: { title: 'nombres', titleExtra: 'apellidoPaterno', subtitle: 'email', fields: ['nroDocumento', 'fechaRegistro', 'visitas', 'canjes'] },
    totals: [count('Participantes registrados'), sum('visitas', 'Visitas acumuladas'), sum('canjes', 'Canjes acumulados')],
    columns: lead(['nombres', 'apellidoPaterno', 'tipoDocumento', 'nroDocumento', 'fechaRegistro', 'visitas', 'canjes'], [...COLUMNAS_PARTICIPANTE, { id: 'estadoTexto', header: 'Estado' }]), detail: { groups: PARTICIPANTES.detail!.groups },
  }),
  'reporte-canjes': report({
    module: 'reporte-canjes', titulo: 'Canjes', icon: 's:ticket-sale', sort: { id: 'fecha', desc: true }, search: { placeholder: 'Promoción, marca, cupón o participante', fields: ['promocion', 'marca', 'cupon', 'documento', 'participante'], global: ['cupon'] },
    filters: [periodo(3), ...DE_QUIEN, { id: 'uso', label: 'Uso', type: 'select', options: opciones(USO) }, TIPO, SUBVENCION, PARTICIPANTE], card: { title: 'promocion', subtitle: 'marca', photo: 'imagen', fields: ['participante', 'cupon', 'uso', 'tipoBeneficioTexto'], footer: { field: 'fecha', label: 'Fecha', empty: 'Sin fecha' } },
    totals: [count('Canjes'), sum('usado', 'Cupones usados'), distinct('beneficios', 'Beneficios canjeados', 'promocionId'), distinct('participantes', 'Participantes que canjearon', 'participanteId')],
    columns: lead(['promocion', 'fecha', 'marca', 'participante', 'cupon', 'uso', 'subvencionado', 'tipoBeneficioTexto'], [nombre('documento'), { id: 'documento', header: 'Nro. documento' }, { id: 'id', header: 'Ítem', type: 'number' }, { id: 'promocion', header: 'Promoción', ref: OFERTA, cell: { image: 'imagen', below: ['marca'] } }, IMAGEN, ...PROMO, { id: 'promocionId', header: 'Código promoción', type: 'number', hidden: true }, { id: 'dispositivo', header: 'Dispositivo', hidden: true }, { id: 'cupon', header: 'Código cupón' }, { id: 'uso', header: 'Uso', type: 'state', states: USO }, { id: 'fechaUso', header: 'Fecha de uso', type: 'date', hidden: true, optional: true },
      { id: 'subvencionado', header: '¿Subvencionado?', type: 'boolean' }, { id: 'tipoBeneficioTexto', header: 'Tipo de beneficio' }, { id: 'operador', header: 'Operador', hidden: true }, ...FECHA, { id: 'anio', header: 'Año canje', hidden: true }, { id: 'mes', header: 'Mes canje', hidden: true }, { id: 'vin', header: 'VIN', module: 'vin' }, { id: 'usuario', header: 'Usuario', hidden: true }]),
  }, ['Canje', 's:ticket-sale']),
  // Una fila por cupón generado, se haya canjeado o no: es lo que baja del límite.
  'reporte-reutilizables': report({
    module: 'reporte-reutilizables', titulo: 'Cupones reutilizables generados', icon: 's:refresh', sort: { id: 'fecha', desc: true }, search: { placeholder: 'Código, beneficio, marca o participante', fields: ['codigo', 'promocion', 'marca', 'documento', 'participante'], global: [] },
    filters: [periodo(1), ...DE_QUIEN, PARTICIPANTE, { id: 'cuponId', label: 'Cupón', type: 'record', module: 'reutilizables', name: ['codigo'] }], card: { title: 'promocion', subtitle: 'marca', photo: 'imagen', fields: ['participante', 'codigo'], footer: { field: 'fecha', label: 'Generado', empty: 'Sin fecha' } },
    totals: [count('Cupones generados'), distinct('beneficios', 'Beneficios', 'promocionId'), distinct('participantes', 'Participantes que generaron', 'participanteId')],
    columns: lead(['promocion', 'fecha', 'codigo', 'marca', 'participante', 'documento'], [nombre('documento'), { id: 'documento', header: 'Nro. documento' }, ...PROMO, { id: 'promocionId', header: 'ID beneficio', type: 'number', hidden: true }, { id: 'promocion', header: 'Beneficio', ref: OFERTA, cell: { image: 'imagen', below: ['marca'] } }, IMAGEN, { id: 'codigo', header: 'Código', ref: { module: 'reutilizables', id: 'cuponId' } }, ...FECHA, { id: 'vin', header: 'VIN', module: 'vin', hidden: true }]),
  }, ['Cupón generado', 's:ticket']),
  'reporte-visitados': report({
    module: 'reporte-visitados', titulo: 'Beneficios visitados', icon: 's:eye', sort: { id: 'visitas', desc: true }, search: { placeholder: 'Participante, promoción o marca', fields: ['documento', 'participante', 'promocion', 'marca'] },
    filters: [periodo(1), ...DE_QUIEN, PARTICIPANTE], card: { title: 'promocion', subtitle: 'marca', photo: 'imagen', fields: ['participante', 'visitas'], footer: { field: 'mes', extra: 'anio', label: 'Visitado en', empty: 'Sin fecha' } },
    totals: [sum('visitas', 'Visitas'), distinct('beneficios', 'Beneficios visitados', 'promocionId'), distinct('participantes', 'Participantes que visitaron', 'participanteId')],
    columns: lead(['promocion', 'marca', 'participante', 'visitas', 'mes', 'anio'], [nombre('documento'), { id: 'documento', header: 'Documento' }, { id: 'vin', header: 'VIN', module: 'vin' }, ...PROMO, { id: 'promocionId', header: 'Código promoción', type: 'number', hidden: true }, { id: 'promocion', header: 'Promoción', ref: OFERTA, cell: { image: 'imagen', below: ['marca'] } }, IMAGEN, { id: 'visitas', header: 'Cantidad de visitas', type: 'number', sortable: true }, { id: 'anio', header: 'Año visita' }, { id: 'mes', header: 'Mes visita', cell: { header: 'Visitado en', join: ['anio'] } }]),
  }, ['Visitas', 's:eye']),
  // A quién escribir. El panel no envía correos: la lista se descarga. Los días sin ingresar se eligen en Configuración del programa.
  'reporte-comunicar': report({
    module: 'reporte-comunicar', titulo: 'Listas para comunicar', singular: 'persona', plural: 'personas', icon: 's:plain', sort: { id: 'dias', desc: false }, search: { placeholder: 'Correo o nombre', fields: ['email', 'participante'], global: [] },
    filters: [{ id: 'motivo', label: 'Motivo', type: 'select', options: opciones(MOTIVO).map(o => (o.value === 'sin-vin' ? { ...o, module: 'vin' } : o)) }, { id: 'consentimiento', label: 'Acepta uso de datos', type: 'select', options: opciones(CONSENTIMIENTO) }, { id: 'periodo', label: 'Fecha de registro', field: 'fechaRegistro', type: 'daterange' }],
    card: { title: 'email', subtitle: 'participante', fields: ['ultimoIngreso', 'dias'], footer: { field: 'fechaRegistro', state: 'motivo', label: 'Registro', empty: '—' } },
    totals: [count('Personas'), { ...sum('sinVin', 'Sin VIN'), module: 'vin' }, sum('sinIngresar', 'Sin ingresar'), sum('noAcepta', 'No aceptan uso de datos')],
    columns: [{ id: 'email', header: 'Correo', sortable: true, cell: { below: ['participante'] } }, { id: 'participante', header: 'Participante', ref: QUIEN, screenOnly: true }, { id: 'nombres', header: 'Nombres', hidden: true }, { id: 'apellidoPaterno', header: 'Apellido paterno', hidden: true }, { id: 'motivo', header: 'Motivo', type: 'state', states: MOTIVO }, { id: 'dias', header: 'Días transcurridos', type: 'number', sortable: true }, { id: 'ultimoIngreso', header: 'Último ingreso', type: 'date', sortable: true, empty: 'Nunca' }, { id: 'fechaRegistro', header: 'Fecha registro', type: 'date', sortable: true }, { id: 'consentimiento', header: 'Acepta uso de datos', type: 'state', states: CONSENTIMIENTO }, { id: 'segmento', header: 'Segmento' }, { id: 'movil', header: 'Móvil', hidden: true }],
    detail: { groups: [{ title: 'Contacto', icon: 's:user-rounded', fields: ['email', 'participante', 'movil', 'segmento', 'consentimiento'] }, { title: 'Motivo', icon: 's:plain', fields: ['motivo', 'dias', 'ultimoIngreso', 'fechaRegistro'] }] },
  }),
  // Una fila por evento: cómo va cada uno. Los correos enviados y fallidos no van, por pedido del negocio.
  'reporte-por-evento': report({
    module: 'reporte-por-evento', titulo: 'Resumen por evento', singular: 'evento', plural: 'eventos', icon: 's:flag', sort: { id: 'fechaHora', desc: true }, search: { placeholder: 'Evento o lugar', fields: ['titulo', 'lugar'], global: [] },
    filters: [{ id: 'periodo', label: 'Fecha del evento', field: 'fechaHora', type: 'daterange' }, ...DE_EVENTO(['publico', 'modalidad', 'situacion'])],
    card: { title: 'titulo', subtitle: 'lugar', photo: 'imagen', fields: ['inscritos', 'entregadas'], footer: { field: 'fechaHora', dateOnly: true, state: 'situacion', label: '', empty: '—' } },
    totals: [count('Eventos'), sum('inscritos', 'Inscripciones'), sum('conEntrada', 'Personas con entrada'), sum('entregadas', 'Entradas entregadas')],
    columns: [{ id: 'titulo', header: 'Evento', sortable: true, ref: { module: 'eventos', id: 'eventoId' }, cell: { image: 'imagen', below: ['lugar'] } }, IMAGEN, { id: 'lugar', header: 'Lugar' }, { id: 'fechaHora', header: 'Fecha del evento', type: 'datetime', sortable: true }, { id: 'fechaFin', header: 'Termina', type: 'datetime', hidden: true }, EVENTOS.columns.find(c => c.id === 'situacion')!, { id: 'inscritos', header: 'Inscritos', type: 'number', sortable: true, count: { module: 'reporte-eventos', filter: 'eventoId' } }, { id: 'conEntrada', header: 'Con entrada', type: 'number', sortable: true }, { id: 'totales', header: 'Entradas totales', type: 'number', sortable: true }, { id: 'entregadas', header: 'Entregadas', type: 'number', sortable: true }, { id: 'disponibles', header: 'Disponibles', type: 'number', sortable: true, empty: 'Por sorteo' },
      ...EVENTOS.columns.filter(c => ['publico', 'modalidad'].includes(c.id)).map(c => ({ ...c, hidden: true })), { id: 'dePrueba', header: 'Entradas de cuentas de prueba', type: 'number', hidden: true }],
    downloads: [{ id: 'asistentes', label: 'Descargar asistentes', path: r => `/reportes/eventos/descargar-excel?f.eventoId=${r['eventoId']}&f.conEntrada=1`, when: r => Number(r['conEntrada']) > 0 }],
    detail: { groups: [{ title: 'Evento', icon: 's:calendar', fields: ['titulo', 'lugar', 'fechaHora', 'fechaFin', 'situacion', 'publico', 'modalidad'] }, { title: 'Entradas', icon: 's:ticket', fields: ['inscritos', 'conEntrada', 'totales', 'entregadas', 'disponibles', 'dePrueba'] }] },
  }),
  // Una fila por inscripción. Es de consulta: anular y sortear se hacen desde el evento.
  'reporte-eventos': report({
    module: 'reporte-eventos', titulo: 'Inscripciones a eventos', singular: 'inscripción', plural: 'inscripciones', icon: 's:checklist-minimalistic', sort: { id: 'fecha', desc: true }, search: { placeholder: 'Evento, participante, documento o código', fields: ['evento', 'participante', 'documento', 'codigo'], global: [] },
    // Sin periodo inicial: el resumen por evento enlaza aquí y debe contar lo mismo, aunque el evento sea antiguo.
    filters: [{ id: 'periodo', label: 'Fecha de inscripción', field: 'fecha', type: 'daterange' }, { id: 'eventoId', label: 'Evento', type: 'select', lookup: 'eventos' }, { id: 'situacion', label: 'Situación', type: 'select', options: Object.entries(INSCRIPCION).map(([value, s]) => ({ value, label: s.label })) }, { id: 'conEntrada', label: 'Tiene entrada', type: 'select', options: [{ value: '1', label: 'Sí' }, { value: '0', label: 'No' }] }, PARTICIPANTE],
    card: { title: 'evento', subtitle: 'codigo', fields: ['participante', 'entradas'], footer: { field: 'fecha', dateOnly: true, state: 'situacion', label: '', empty: '—' } },
    totals: [count('Inscripciones'), distinct('eventos', 'Eventos', 'eventoId'), distinct('participantes', 'Participantes inscritos', 'participanteId'), sum('entradas', 'Entradas entregadas')],
    columns: [{ id: 'evento', header: 'Evento', sortable: true, ref: { module: 'eventos', id: 'eventoId' } }, { id: 'fecha', header: 'Se inscribió', type: 'datetime', sortable: true }, { ...nombre('documento'), screenOnly: false }, { id: 'documento', header: 'Nro. documento' }, { id: 'situacion', header: 'Situación', type: 'state', states: INSCRIPCION }, { id: 'acompanantes', header: 'Acompañantes', type: 'number' }, { id: 'entradas', header: 'Entradas', type: 'number', empty: 'Ninguna' },
      { id: 'codigo', header: 'Código' }, { id: 'vin', header: 'VIN', module: 'vin' }, { id: 'segmento', header: 'Segmento', hidden: true }, { id: 'email', header: 'Email', hidden: true }],
  }, ['Inscripción', 's:checklist-minimalistic']),
  'reporte-intentos': report({
    module: 'reporte-intentos', titulo: 'Intentos de ingreso', icon: 's:shield-warning', sort: { id: 'fallidos', desc: true }, search: { placeholder: 'Nombre, usuario o documento', fields: ['participante', 'usuario', 'documento'] },
    card: { title: 'participante', initials: 'participante', subtitle: 'usuario', opensRef: true, fields: ['fallidos', 'exitosos'] },
    totals: [count('Usuarios'), sum('fallidos', 'Intentos fallidos'), sum('exitosos', 'Ingresos exitosos')],
    columns: [{ id: 'participante', header: 'Participante', sortable: true, ref: QUIEN, screenOnly: true, empty: 'Usuario no registrado', cell: { below: ['usuario'] } }, { id: 'usuario', header: 'Usuario', sortable: true }, { id: 'documento', header: 'Nro. documento', hidden: true }, { id: 'fallidos', header: 'Fallidos', type: 'number', sortable: true }, { id: 'exitosos', header: 'Exitosos', type: 'number', sortable: true }],
  }),
  'reporte-visitas': report({
    module: 'reporte-visitas', titulo: 'Ingresos a la plataforma', icon: 's:smartphone', sort: { id: 'fecha', desc: true }, filters: [periodo(1), DISPOSITIVO], search: { placeholder: 'Documento, nombres o email', fields: ['documento', 'nombres', 'apellidos', 'email'] }, card: { title: 'nombres', titleExtra: 'apellidos', subtitle: 'email', fields: ['fecha', 'dispositivo', 'accesos', 'estadoTexto'] },
    totals: [sum('accesos', 'Accesos'), distinct('participantes', 'Participantes que ingresaron', 'participanteId')],
    columns: lead(['nombres', 'apellidos', 'fecha', 'accesos', 'dispositivo', 'documento'], [{ id: 'documento', header: 'Nro. documento' }, { id: 'vin', header: 'VIN', module: 'vin' }, { id: 'nombres', header: 'Nombres', sortable: true, ref: QUIEN, cell: { header: 'Participante', join: ['apellidos'], below: ['documento'] } }, { id: 'apellidos', header: 'Apellidos', sortable: true }, { id: 'email', header: 'Email' }, { id: 'dispositivo', header: 'Dispositivo' }, { id: 'estadoTexto', header: 'Estado' }, { id: 'accesos', header: 'Accesos', type: 'number', sortable: true }, { id: 'fecha', header: 'Fecha', type: 'date', sortable: true }]),
  }, ['Ingreso', 's:smartphone']),
};
