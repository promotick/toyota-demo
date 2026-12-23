import { ColumnDef, ResourceDef } from '../../shared/resource/resource.model';
import { FOTO } from '../image-specs';

type States = NonNullable<ColumnDef['states']>;
const opciones = (s: States) => Object.entries(s).map(([value, x]) => ({ value, label: x.label }));

const MODALIDAD: States = {
  sorteo: { label: 'Sorteo', tone: 'info', icon: 's:star' }, directo: { label: 'Entrada directa', tone: 'neutral', icon: 's:ticket' }, externo: { label: 'En otra página', tone: 'neutral', icon: 's:link' },
};
/** Cómo va la inscripción. La calcula el servidor con la hora del programa. */
const SITUACION: States = {
  abierta: { label: 'Inscripción abierta', tone: 'success', icon: 's:check-circle' }, 'por-sortear': { label: 'Por sortear', tone: 'warning', icon: 's:clock-circle' }, sorteado: { label: 'Sorteado', tone: 'info', icon: 's:star' },
  agotado: { label: 'Sin entradas', tone: 'neutral', icon: 's:close-circle' }, finalizado: { label: 'Finalizado', tone: 'neutral', icon: 's:calendar' },
};
const INSCRIPCION: States = {
  'en-sorteo': { label: 'Participa en el sorteo', tone: 'info', icon: 's:clock-circle' }, ganador: { label: 'Ganador', tone: 'success', icon: 's:star' }, 'no-seleccionado': { label: 'No seleccionado', tone: 'neutral', icon: 's:close-circle' },
  confirmada: { label: 'Entrada confirmada', tone: 'success', icon: 's:check-circle' }, anulada: { label: 'Anulada', tone: 'danger', icon: 's:close-circle' },
};
/** A quién va dirigido. Un evento masivo lo ve todo el programa; uno privado, solo sus invitados. */
const PUBLICO: States = { masivo: { label: 'Masivo', tone: 'neutral', icon: 's:users-group-rounded' }, privado: { label: 'Privado', tone: 'info', icon: 's:lock-keyhole-minimalistic' } };
const ORIGEN: States = { segmento: { label: 'Segmento', tone: 'neutral', icon: 's:layers' }, vin: { label: 'VIN', tone: 'neutral', icon: 's:qr-code' }, participante: { label: 'Elegido', tone: 'neutral', icon: 's:user-rounded' } };
const privado = (v: Record<string, unknown>) => v['publico'] === 'privado';
const FORMATO: States = { qr: { label: 'Código QR', tone: 'neutral', icon: 's:qr-code' }, pdf: { label: 'PDF', tone: 'neutral', icon: 's:document' } };
const ESTADO = { id: 'estado', label: 'Estado', type: 'select' as const, options: [{ value: '1', label: 'Activo' }, { value: '0', label: 'Inactivo' }] };
const es = (m: string) => (v: Record<string, unknown>) => v['modalidad'] === m;
const propia = (v: Record<string, unknown>) => v['modalidad'] === 'sorteo' || v['modalidad'] === 'directo';

/** Se puede sortear cuando cerró la inscripción o, ya sorteado, si se anuló a un ganador y queda alguien para reemplazarlo. */
export const canDraw = (r: Record<string, unknown>) => Number(r['candidatos']) > 0 && (r['situacion'] === 'por-sortear' || (r['situacion'] === 'sorteado' && Number(r['vacantes']) > 0));

export const EVENTOS: ResourceDef = {
  module: 'eventos', titulo: 'Eventos', singular: 'evento', plural: 'eventos', nuevo: 'Nuevo evento', icon: 's:calendar', view: 'cards', toggle: true, sort: { id: 'fechaHora', desc: true },
  search: { placeholder: 'Título, lugar o descripción', fields: ['titulo', 'lugar', 'zona', 'descripcion'], global: ['titulo'] },
  filters: [{ id: 'publico', label: 'Público', type: 'select', options: opciones(PUBLICO) }, { id: 'modalidad', label: 'Modalidad', type: 'select', options: opciones(MODALIDAD) }, { id: 'situacion', label: 'Situación', type: 'select', options: opciones(SITUACION) }, ESTADO, { id: 'conImagen', label: 'Imagen', type: 'select', options: [{ value: '1', label: 'Con imagen' }, { value: '0', label: 'Sin imagen' }] }],
  images: { missing: { id: 'conImagen', value: '0' } },
  card: { title: 'titulo', subtitle: 'fechaHora', image: 'imagen', fields: ['lugar', 'inscripciones'], footer: { field: 'cupo', state: 'situacion', label: '', empty: 'En otra página' } },
  shortcuts: [{ module: 'inscripciones', label: 'Inscritos' }],
  related: [{ module: 'inscripciones', filter: 'eventoId', title: 'Inscritos', show: { detail: 'participante', date: 'fecha' } }, { module: 'invitados', filter: 'eventoId', show: { detail: 'segmento' } }],
  actions: [{
    id: 'sortear', module: 'inscripciones', icon: 's:star', when: canDraw, label: r => (r['situacion'] === 'sorteado' ? 'Cubrir lugares' : 'Realizar sorteo'),
    load: () => import('./raffle-dialog.component').then(m => m.RaffleDialogComponent),
  }],
  notices: [
    { tone: 'info', title: 'Listo para sortear', when: r => r['situacion'] === 'por-sortear' && Number(r['candidatos']) > 0, text: r => `La inscripción cerró con ${Number(r['candidatos']) === 1 ? '1 persona' : `${r['candidatos']} personas`} en el sorteo.` },
    { tone: 'warning', title: 'Nadie se inscribió', when: r => r['situacion'] === 'por-sortear' && !Number(r['candidatos']), text: () => 'La inscripción cerró sin participantes. Para reabrirla, cambia la fecha del sorteo.' },
    { tone: 'warning', title: 'Faltan ganadores', when: r => r['situacion'] === 'sorteado' && Number(r['vacantes']) > 0, text: r => `${Number(r['vacantes']) === 1 ? 'Queda 1 lugar libre' : `Quedan ${r['vacantes']} lugares libres`}. ${Number(r['candidatos']) ? 'Puedes sortearlo entre quienes no salieron elegidos.' : 'Ya no hay inscritos para reemplazar.'}` },
  ],
  columns: [
    { id: 'id', header: 'ID', type: 'number', sortable: true, hidden: true }, { id: 'imagen', header: 'Imagen', type: 'image' }, { id: 'titulo', header: 'Título', sortable: true, cell: { header: 'Evento', image: 'imagen', below: ['lugar'] } }, { id: 'lugar', header: 'Lugar' },
    { id: 'zona', header: 'Distrito', hidden: true }, { id: 'fechaHora', header: 'Fecha y hora', type: 'datetime', sortable: true }, { id: 'publico', header: 'Público', type: 'state', states: PUBLICO }, { id: 'modalidad', header: 'Modalidad', type: 'state', states: MODALIDAD }, { id: 'situacion', header: 'Situación', type: 'state', states: SITUACION },
    { id: 'inscripciones', header: 'Inscritos', type: 'number', sortable: true, count: { module: 'inscripciones', filter: 'eventoId' } }, { id: 'cupo', header: 'Cupo', empty: 'En otra página', optional: true }, { id: 'fechaSorteo', header: 'Fecha del sorteo', type: 'datetime', sortable: true, hidden: true, optional: true },
    { id: 'enlace', header: 'Enlace de inscripción', type: 'link', hidden: true, optional: true }, { id: 'descripcion', header: 'Descripción', type: 'note', hidden: true },
  ],
  detail: {
    groups: [
      { title: 'Evento', icon: 's:calendar', section: 'datos', fields: ['descripcion', 'id'] },
      { title: 'Público', icon: 's:users-group-rounded', section: 'publico', fields: ['publico', 'invitadosTotal', 'segmentosInvitados', 'vinesInvitados', 'participantesInvitados'] },
      { title: 'Fecha y lugar', icon: 's:map-point', section: 'lugar', fields: ['fechaHora', 'lugar', 'direccion', 'zona', 'comoLlegar', 'ubicacion'] },
      { title: 'Inscripción', icon: 's:ticket', section: 'inscripcion', fields: ['situacion', 'modalidad', 'enlace', 'inscripciones', 'cupo', 'maxAcompanantes', 'formatoEntrada', 'fechaSorteo', 'sorteadoEn', 'sorteadoPor'] },
      { title: 'Términos y condiciones', icon: 's:document', section: 'terminos', fields: ['terminos'] },
    ],
    extra: [
      { id: 'direccion', header: 'Dirección', optional: true }, { id: 'comoLlegar', header: 'Cómo llegar', type: 'note', optional: true }, { id: 'ubicacion', header: 'Ubicación en el mapa', type: 'map' },
      { id: 'invitadosTotal', header: 'Personas invitadas', type: 'number', optional: true },
      { id: 'segmentosInvitados', header: 'Segmentos', type: 'list', optional: true, module: 'catalogos', ref: { module: 'catalogos', id: 'segmentosInvitadosIds' } }, { id: 'vinesInvitados', header: 'VIN elegidos', type: 'number', optional: true, module: 'vin' }, { id: 'participantesInvitados', header: 'Participantes elegidos', type: 'number', optional: true },
       { id: 'maxAcompanantes', header: 'Acompañantes por persona', type: 'number', optional: true }, { id: 'formatoEntrada', header: 'Entrada', type: 'state', states: FORMATO, optional: true },
      { id: 'sorteadoEn', header: 'Se sorteó', type: 'datetime', optional: true }, { id: 'sorteadoPor', header: 'Lo sorteó', optional: true }, { id: 'terminos', header: 'Texto', type: 'note', empty: 'Sin términos y condiciones' },
    ],
  },
  hub: {
    photo: 'imagen', status: 'situacion', facts: ['fechaHora', 'lugar'], counts: [{ field: 'inscripciones', tab: 'inscritos' }, { field: 'invitadosTotal', tab: 'invitados' }],
    tabs: [{ id: 'inscritos', label: 'Inscritos', list: { module: 'inscripciones', columns: ['participante', 'codigo', 'situacion', 'acompanantes', 'fecha'], filter: 'situacion', when: r => r['modalidad'] !== 'externo' } }, { id: 'invitados', label: 'Invitados', list: { module: 'invitados', columns: ['participante', 'vin', 'segmento', 'origen', 'inscrito'], filter: 'inscrito', when: privado } }],
  },
  endpoints: { save: '/beneficios/eventos/actualizar' },
  form: {
    page: true,
    sections: [
      { id: 'datos', title: 'Datos del evento', step: 'Evento', fields: [
        { id: 'titulo', label: 'Título', type: 'text', required: true, maxLength: 80, wide: true }, { id: 'descripcion', label: 'Descripción', type: 'textarea', required: true, maxLength: 1000, wide: true },
        { id: 'imagen', label: 'Imagen del evento', type: 'image', space: FOTO, required: true, wide: true },
      ] },
      { id: 'lugar', title: 'Fecha y lugar', step: 'Evento', fields: [
        { id: 'fechaHora', label: 'Fecha y hora del evento', type: 'datetime', required: true, wide: true, future: true }, { id: 'lugar', label: 'Lugar', type: 'text', required: true, maxLength: 100, wide: true, hint: 'Ej. Explanada del estadio.' },
        { id: 'direccion', label: 'Dirección', type: 'text', maxLength: 160, wide: true, hint: 'Calle y número, o una referencia.' },
        { id: 'ubigeo', label: 'Departamento, provincia y distrito', type: 'ubigeo', required: true, wide: true },
        { id: 'ubicacion', label: 'Ubicación en el mapa', type: 'location', centerFrom: 'ubigeo', wide: true },
        { id: 'comoLlegar', label: 'Cómo llegar', type: 'textarea', maxLength: 500, wide: true, hint: 'Puerta de ingreso, estacionamiento o transporte. Servirá para el correo a los inscritos.' },
      ] },
      { id: 'publico', title: 'Público', step: 'Público', fields: [
        { id: 'publico', label: 'Quién puede verlo e inscribirse', type: 'choice', required: true, initial: 'masivo', wide: true, options: [{ value: 'masivo', label: 'Masivo', hint: 'Todos los participantes, de cualquier segmento.' }, { value: 'privado', label: 'Privado', hint: 'Solo los invitados que elijas.' }] },
        { id: 'invitados', label: 'Invitados', type: 'guests', required: true, wide: true, showIf: privado },
      ] },
      { id: 'inscripcion', title: 'Inscripción', step: 'Inscripción', fields: [
        { id: 'modalidad', label: 'Modalidad', type: 'choice', required: true, wide: true, options: [{ value: 'sorteo', label: 'Sorteo', hint: 'Se inscriben y luego se elige a los ganadores al azar.' }, { value: 'directo', label: 'Entrada directa', hint: 'La reciben al inscribirse, hasta agotar.' }, { value: 'externo', label: 'En otra página', hint: 'La inscripción se hace en el enlace que indiques.' }] },
        { id: 'enlace', label: 'Enlace de inscripción', type: 'url', required: true, maxLength: 300, wide: true, showIf: es('externo') },
        { id: 'fechaSorteo', label: 'Fecha y hora del sorteo', type: 'datetime', required: true, wide: true, future: true, before: 'fechaHora', showIf: es('sorteo'), hint: 'La inscripción cierra en ese momento.' },
        { id: 'ganadores', label: 'Ganadores', type: 'integer', min: 1, max: 100000, required: true, showIf: es('sorteo') },
        { id: 'aforo', label: 'Entradas disponibles', type: 'integer', min: 1, max: 100000, required: true, showIf: es('directo'), hint: 'Los acompañantes también cuentan.' },
        { id: 'maxAcompanantes', label: 'Acompañantes por persona', type: 'integer', min: 0, max: 10, required: true, initial: 0, showIf: propia, hint: 'Con 0, la entrada es individual.' },
        { id: 'formatoEntrada', label: 'Formato de la entrada', type: 'choice', options: opciones(FORMATO), required: true, wide: true, initial: 'qr', showIf: propia },
      ] },
      { id: 'terminos', title: 'Términos y condiciones', step: 'Inscripción', fields: [{ id: 'terminos', label: 'Términos y condiciones', type: 'textarea', maxLength: 2000, wide: true, hint: 'Una condición por línea.' }] },
    ],
    rules: [{ field: 'fechaSorteo', message: 'El sorteo debe ser antes del evento.', valid: v => v['modalidad'] !== 'sorteo' || !v['fechaHora'] || String(v['fechaSorteo']) < String(v['fechaHora']) }],
  },
  importer: { note: 'Los eventos nuevos quedan como masivos. Para hacerlos privados, edita cada uno y elige a sus invitados.', template: 'formato-carga-evento', keyOf: v => `${v['titulo']}|${v['fecha']}`, guides: [{ label: 'Distritos', lookup: 'distritos' }], columns: [
    { key: 'titulo', title: 'Título', type: 'text', required: true, maxLength: 80, help: 'Nombre del evento.', example: 'Ruta gastronómica' },
    { key: 'descripcion', title: 'Descripción', type: 'text', required: true, maxLength: 1000, help: 'De qué trata.', example: 'Recorrido con cata y cena.' },
    { key: 'fecha', title: 'Fecha', type: 'date', required: true, help: 'AAAA-MM-DD o dd/mm/aaaa.', example: '2027-02-14' },
    { key: 'hora', title: 'Hora', type: 'text', required: true, maxLength: 5, help: 'hh:mm en 24 horas.', example: '19:30' },
    { key: 'lugar', title: 'Lugar', type: 'text', required: true, maxLength: 100, help: 'Dónde se realiza.', example: 'Centro de convenciones' },
    { key: 'direccion', title: 'Dirección', type: 'text', maxLength: 160, help: 'Calle y número, o una referencia.', example: 'Av. Principal 123' },
    { key: 'distritoId', title: 'ID distrito', type: 'integer', lookup: 'distritos', required: true, help: 'ID de la lista Distritos (ubigeo).', example: 150122 },
    { key: 'latitud', title: 'Latitud', type: 'text', decimal: true, min: -90, max: 90, help: 'Grados con punto decimal. Va junto con la longitud.', example: '-12.1211' },
    { key: 'longitud', title: 'Longitud', type: 'text', decimal: true, min: -180, max: 180, help: 'Grados con punto decimal.', example: '-77.0297' },
    { key: 'modalidad', title: 'Modalidad', type: 'option', options: ['sorteo', 'directo', 'externo'], required: true, help: 'sorteo, directo o externo.', example: 'sorteo' },
    { key: 'enlace', title: 'Enlace de inscripción', type: 'text', maxLength: 300, help: 'Solo externo. Dirección https://', example: '' },
    { key: 'fechaSorteo', title: 'Fecha del sorteo', type: 'date', help: 'Solo sorteo. La inscripción cierra ese día a las 23:59.', example: '2027-02-07' },
    { key: 'ganadores', title: 'Ganadores', type: 'integer', min: 1, help: 'Solo sorteo.', example: 20 },
    { key: 'aforo', title: 'Entradas disponibles', type: 'integer', min: 1, help: 'Solo directo. Cuenta a los acompañantes.', example: '' },
    { key: 'maxAcompanantes', title: 'Acompañantes', type: 'integer', min: 0, max: 10, help: 'Por persona. Vacío: ninguno.', example: 1 },
  ] },
};

/** Las crea la plataforma cuando alguien se inscribe: desde aquí se consultan, se descargan y se anulan. */
export const INSCRIPCIONES: ResourceDef = {
  module: 'inscripciones', titulo: 'Inscritos', singular: 'inscripción', plural: 'inscripciones', icon: 's:checklist-minimalistic', view: 'table', sort: { id: 'fecha', desc: true },
  search: { placeholder: 'Código, nombre o documento', fields: ['codigo', 'participante', 'documento'], global: ['codigo'] },
  filters: [
    { id: 'eventoId', label: 'Evento', type: 'select', lookup: 'eventos' }, { id: 'situacion', label: 'Situación', type: 'select', options: opciones(INSCRIPCION) },
    { id: 'participanteId', label: 'Participante', type: 'record', module: 'participantes', name: ['nombres', 'apellidoPaterno'] },
  ],
  totals: [{ id: 'inscripciones', label: 'Inscripciones', op: 'count' }, { id: 'entradas', label: 'Entradas entregadas', op: 'sum', field: 'entradas' }],
  card: { title: 'codigo', heading: 'participante', initials: 'participante', subtitle: 'evento', fields: ['codigo', 'acompanantes'], footer: { field: 'fecha', dateOnly: true, state: 'situacion', label: '', empty: '—' } },
  cancel: { when: r => r['situacion'] !== 'anulada' && r['situacion'] !== 'no-seleccionado' && r['vigente'] === true, reason: 'Solo se anulan inscripciones vigentes de eventos que no han pasado.', note: 'La persona pierde su lugar y no podrá inscribirse otra vez. Sus entradas quedan libres.' },
  columns: [
    { id: 'codigo', header: 'Código', sortable: true, cell: { header: 'Inscripción', below: ['evento'] } }, { id: 'evento', header: 'Evento', sortable: true, ref: { module: 'eventos', id: 'eventoId' } },
    { id: 'participante', header: 'Participante', sortable: true, ref: { module: 'participantes', id: 'participanteId' } }, { id: 'documento', header: 'Documento', hidden: true }, { id: 'email', header: 'Email', hidden: true },
    { id: 'situacion', header: 'Situación', type: 'state', states: INSCRIPCION }, { id: 'acompanantes', header: 'Acompañantes', type: 'number' }, { id: 'entradas', header: 'Entradas', type: 'number', empty: 'Ninguna' },
    { id: 'fecha', header: 'Se inscribió', type: 'datetime', sortable: true }, { id: 'motivo', header: 'Motivo de anulación', hidden: true, optional: true },
  ],
  detail: { groups: [
    { title: 'Inscripción', icon: 's:ticket', fields: ['situacion', 'evento', 'acompanantes', 'entradas', 'fecha', 'motivo'] }, { title: 'Participante', icon: 's:user-rounded', fields: ['participante', 'documento', 'email'] },
  ] },
};

/** Cada persona invitada a un evento privado, una sola vez aunque llegue por varios caminos. Se calcula al consultarlo: quien entra a un segmento invitado queda invitado. */
export const INVITADOS: ResourceDef = {
  module: 'invitados', titulo: 'Invitados', singular: 'invitado', plural: 'invitados', icon: 's:users-group-rounded', view: 'table', sort: { id: 'participante', desc: false },
  search: { placeholder: 'Nombre, documento o VIN', fields: ['participante', 'documento', 'vin'] },
  filters: [
    { id: 'eventoId', label: 'Evento', type: 'select', lookup: 'eventos' }, { id: 'inscrito', label: 'Inscripción', type: 'select', options: [{ value: '1', label: 'Ya se inscribió' }, { value: '0', label: 'Aún no se inscribe' }] },
    { id: 'origen', label: 'Invitado por', type: 'select', options: opciones(ORIGEN), field: 'origenIds' },
  ],
  card: { title: 'participante', initials: true, subtitle: 'evento', fields: ['vin', 'segmento'], footer: { field: 'origen', label: 'Invitado por', empty: '—' } },
  columns: [
    { id: 'participante', header: 'Participante', sortable: true, ref: { module: 'participantes', id: 'participanteId' } }, { id: 'evento', header: 'Evento', sortable: true, ref: { module: 'eventos', id: 'eventoId' } }, { id: 'documento', header: 'Documento', hidden: true },
    { id: 'vin', header: 'VIN', module: 'vin', ref: { module: 'vin', id: 'vinId' } }, { id: 'segmento', header: 'Segmento', ref: { module: 'catalogos', id: 'catalogoId' } }, { id: 'origen', header: 'Invitado por', type: 'list' }, { id: 'inscrito', header: 'Se inscribió', type: 'boolean' },
  ],
  detail: { groups: [{ title: 'Invitación', icon: 's:calendar', fields: ['evento', 'origen', 'inscrito'] }, { title: 'Participante', icon: 's:user-rounded', fields: ['participante', 'documento', 'vin', 'segmento'] }] },
};
