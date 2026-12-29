import { ColumnDef, FilterDef, ResourceDef } from '../../shared/resource/resource.model';

/** Las 26 columnas de Participantes y de su reporte. «Estado» la dibuja el interruptor cuando el recurso lo tiene. */
export const COLUMNAS_PARTICIPANTE: readonly ColumnDef[] = [
  { id: 'id', header: 'ID participante', type: 'number', sortable: true }, { id: 'nombres', header: 'Nombres', sortable: true, cell: { header: 'Participante', join: ['apellidoPaterno'], below: ['email'] } }, { id: 'apellidoPaterno', header: 'Apellido paterno', sortable: true },
  { id: 'tipoDocumento', header: 'Tipo documento', cell: { header: 'Documento', join: ['nroDocumento'] } }, { id: 'nroDocumento', header: 'Nro. documento' }, { id: 'usuario', header: 'Usuario', hidden: true }, { id: 'email', header: 'Email' }, { id: 'movil', header: 'Móvil', hidden: true },
  { id: 'catalogo', header: 'Segmento', ref: { module: 'catalogos', id: 'catalogoId' } }, { id: 'vin', header: 'VIN', module: 'vin', empty: 'Sin VIN', ref: { module: 'vin', id: 'vinId' } }, { id: 'fechaRegistro', header: 'Fecha registro', type: 'date', sortable: true },
  { id: 'aceptaTyc', header: 'Acepta TyC', type: 'boolean', hidden: true }, { id: 'aceptaDatos', header: 'Acepta uso de datos', type: 'boolean', hidden: true },
  { id: 'anioCrea', header: 'Año crea', hidden: true }, { id: 'mesCrea', header: 'Mes crea', hidden: true },
  { id: 'visitas', header: 'Visitas acumuladas', type: 'number', sortable: true }, { id: 'anioVisita', header: 'Año última visita', hidden: true }, { id: 'mesVisita', header: 'Mes última visita', hidden: true },
  { id: 'categoriaVisita', header: 'Categoría última visita', hidden: true }, { id: 'marcaVisita', header: 'Marca última visita', hidden: true },
  { id: 'canjes', header: 'Canjes acumulados', type: 'number', sortable: true }, { id: 'anioCanje', header: 'Año último canje', hidden: true }, { id: 'mesCanje', header: 'Mes último canje', hidden: true },
  { id: 'categoriaCanje', header: 'Categoría último canje', hidden: true }, { id: 'marcaCanje', header: 'Marca último canje', hidden: true },
];

/** También en su reporte, que es el que se descarga. */
export const CON_VIN: FilterDef = { id: 'conVin', label: 'VIN', type: 'select', module: 'vin', options: [{ value: '1', label: 'Con VIN' }, { value: '0', label: 'Sin VIN' }] };

export const PARTICIPANTES: ResourceDef = {
  module: 'participantes', titulo: 'Participantes', singular: 'participante', plural: 'participantes', icon: 's:users-group-rounded', view: 'table', toggle: true, sort: { id: 'id', desc: true },
  search: { placeholder: 'Nombre, documento o email', fields: ['nombres', 'apellidoPaterno', 'nroDocumento', 'usuario', 'email'] },
  filters: [{ id: 'catalogoId', label: 'Segmento', type: 'select', lookup: 'catalogos' }, CON_VIN, { id: 'estado', label: 'Estado', type: 'select', options: [{ value: '1', label: 'Activo' }, { value: '0', label: 'Inactivo' }] }, { id: 'prueba', label: 'Cuenta de prueba', type: 'select', options: [{ value: '1', label: 'Sí' }, { value: '0', label: 'No' }] }],
  card: { title: 'nombres', titleExtra: 'apellidoPaterno', initials: true, subtitle: 'email', fields: ['visitas', 'canjes'], footer: { status: true, field: 'nroDocumento', label: 'Doc.', empty: 'Sin documento' } },
  uploads: [{ module: 'participantes-carga', label: 'Importar Excel' }],
  // Las de prueba no se cuentan en los reportes: sus dominios se eligen en Configuración del programa.
  columns: [...COLUMNAS_PARTICIPANTE, { id: 'prueba', header: 'Cuenta de prueba', type: 'boolean', hidden: true }],
  // El año y el mes de cada última visita o canje son para el reporte; aquí la pestaña Actividad da la fecha exacta.
  related: [{ module: 'reporte-canjes', filter: 'participanteId', title: 'Beneficios canjeados en los últimos 12 meses', months: 12, show: { title: 'promocion', detail: 'marca', date: 'fecha', link: { module: 'beneficios', id: 'promocionId' } } }, { module: 'reporte-visitados', filter: 'participanteId', title: 'Beneficios visitados en los últimos 12 meses', months: 12, show: { title: 'promocion', detail: 'mes', link: { module: 'beneficios', id: 'promocionId' } } }, { module: 'inscripciones', filter: 'participanteId', title: 'Eventos en los que se inscribió', show: { title: 'evento', detail: 'situacion', date: 'fecha' } }],
  hub: {
    initials: true, facts: ['email', 'catalogo'], counts: [], hide: ['visitas', 'canjes', 'estadoTexto'],
    tabs: [
      { id: 'canjes', label: 'Canjes', list: { module: 'reporte-canjes', columns: ['promocion', 'categoria', 'cupon', 'fecha'] } },
      { id: 'visitas', label: 'Visitas', list: { module: 'reporte-visitados', columns: ['promocion', 'categoria', 'visitas', 'mes'] } },
      { id: 'eventos', label: 'Eventos', list: { module: 'inscripciones', title: 'Eventos en los que se inscribió', columns: ['evento', 'codigo', 'situacion', 'acompanantes', 'fecha'], filter: 'situacion' } },
    ],
  },
  detail: { activity: true, groups: [
    { title: 'Contacto', icon: 's:user-rounded', fields: ['email', 'movil', 'tipoDocumento', 'nroDocumento', 'vin'] },
    { title: 'Uso del programa', icon: 's:chart-2', fields: ['catalogo', 'visitas', 'categoriaVisita', 'marcaVisita', 'canjes', 'categoriaCanje', 'marcaCanje'] },
    { title: 'Registro', icon: 's:user-check', fields: ['estadoTexto', 'fechaRegistro', 'usuario', 'id', 'aceptaTyc', 'aceptaDatos', 'prueba'] },
  ] },
};

/** Módulo propio en el menú: comparte la pantalla de carga del motor, pero tiene su URL y sus permisos. */
export const CARGA_PARTICIPANTES: ResourceDef = {
  module: 'participantes-carga', titulo: 'Carga de participantes', singular: 'participante', plural: 'participantes', icon: 's:upload-minimalistic', view: 'table', sort: { id: 'id', desc: true }, columns: [], search: { placeholder: '', fields: [] }, card: { title: 'id', fields: [] },
  importer: { template: 'formato-carga-participantes', keyOf: v => String(v['nroDocumento']), guides: [{ label: 'Segmentos válidos', lookup: 'catalogos' }], columns: [
    { key: 'tipoDocumento', title: 'Tipo documento', type: 'option', options: ['DNI', 'CE', 'PAS'], required: true, help: 'DNI, CE o PAS.', example: 'DNI' },
    { key: 'nroDocumento', title: 'Nro documento', type: 'code', maxLength: 12, required: true, help: 'Sin espacios.', example: '00000001' },
    { key: 'nombres', title: 'Nombres', type: 'text', maxLength: 60, required: true, help: 'Nombres del participante.', example: 'Nombre de ejemplo' },
    { key: 'apellidoPaterno', title: 'Apellido paterno', type: 'text', maxLength: 60, required: true, help: 'Primer apellido.', example: 'Apellido' },
    { key: 'email', title: 'Email', type: 'email', required: true, help: 'Correo de ingreso.', example: 'persona@example.com' },
    { key: 'movil', title: 'Móvil', type: 'code', maxLength: 12, help: 'Solo dígitos.', example: '900000000' },
    // Con VIN obligatorio no se pide: el participante lleva el segmento de su VIN.
    { key: 'catalogoId', unless: 'vinObligatorio', title: 'ID segmento', aliases: ['ID catálogo'], type: 'integer', lookup: 'catalogos', required: true, help: 'ID de la lista Segmentos válidos.', example: 1 },
    { key: 'vin', title: 'VIN', type: 'code', module: 'vin', rule: 'vinObligatorio', maxLength: 17, help: 'Debe estar registrado en VIN y no tener participante. Le da su segmento.', example: 'JTDBR32E720123456' },
  ] },
};
