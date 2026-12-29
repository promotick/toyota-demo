import { ColumnDef, ResourceDef } from '../../shared/resource/resource.model';
import { FOTO } from '../image-specs';

type States = NonNullable<ColumnDef['states']>;
const opciones = (s: States) => Object.entries(s).map(([value, x]) => ({ value, label: x.label }));

const MODALIDAD: States = {
  directo: { label: 'Entrada directa', tone: 'neutral', icon: 's:ticket' }, sorteo: { label: 'Sorteo', tone: 'info', icon: 's:star' },
};
/** Cómo va la inscripción. La calcula el servidor con la hora del programa. */
const SITUACION: States = {
  programado: { label: 'Programado', tone: 'neutral', icon: 's:hourglass' },
  abierta: { label: 'Inscripción abierta', tone: 'success', icon: 's:check-circle' }, 'por-sortear': { label: 'Por sortear', tone: 'warning', icon: 's:clock-circle' }, sorteado: { label: 'Sorteado', tone: 'info', icon: 's:star' },
  agotado: { label: 'Sin entradas', tone: 'neutral', icon: 's:close-circle' }, 'en-curso': { label: 'En curso', tone: 'info', icon: 's:map-point' }, finalizado: { label: 'Finalizado', tone: 'neutral', icon: 's:calendar' },
};
export const INSCRIPCION: States = {
  'en-sorteo': { label: 'Participa en el sorteo', tone: 'info', icon: 's:clock-circle' }, ganador: { label: 'Ganador', tone: 'success', icon: 's:star' }, 'no-seleccionado': { label: 'No seleccionado', tone: 'neutral', icon: 's:close-circle' },
  confirmada: { label: 'Entrada confirmada', tone: 'success', icon: 's:check-circle' }, anulada: { label: 'Anulada', tone: 'danger', icon: 's:close-circle' },
};
/** Lo mismo, para un invitado: puede no haberse inscrito. */
const RESPUESTA: States = { 'sin-inscribir': { label: 'Aún no se inscribe', tone: 'neutral', icon: 's:hourglass' }, ...INSCRIPCION };
/** A quién va dirigido. Un evento masivo lo ve todo el programa; uno privado, solo sus invitados. */
const PUBLICO: States = { masivo: { label: 'Masivo', tone: 'neutral', icon: 's:users-group-rounded' }, privado: { label: 'Privado', tone: 'info', icon: 's:lock-keyhole-minimalistic' } };
const ORIGEN: States = { segmento: { label: 'Segmento', tone: 'neutral', icon: 's:layers' }, vin: { label: 'VIN', tone: 'neutral', icon: 's:qr-code' }, participante: { label: 'Elegido', tone: 'neutral', icon: 's:user-rounded' } };
const privado = (v: Record<string, unknown>) => v['publico'] === 'privado';
const FORMATO: States = { qr: { label: 'QR', tone: 'neutral', icon: 's:qr-code' }, pdf: { label: 'PDF', tone: 'neutral', icon: 's:document' }, codigo: { label: 'Código', tone: 'neutral', icon: 's:code' } };
const ESTADO = { id: 'estado', label: 'Estado', type: 'select' as const, options: [{ value: '1', label: 'Activo' }, { value: '0', label: 'Inactivo' }] };
const es = (m: string) => (v: Record<string, unknown>) => v['modalidad'] === m;

/** Se puede sortear cuando cerró la inscripción o, ya sorteado, si se anuló a un ganador y queda alguien para reemplazarlo. */
export const canDraw = (r: Record<string, unknown>) => Number(r['candidatos']) > 0 && (r['situacion'] === 'por-sortear' || (r['situacion'] === 'sorteado' && Number(r['vacantes']) > 0));

export const EVENTOS: ResourceDef = {
  module: 'eventos', titulo: 'Eventos', singular: 'evento', plural: 'eventos', nuevo: 'Nuevo evento', icon: 's:calendar', view: 'cards', toggle: true, sort: { id: 'fechaHora', desc: true },
  search: { placeholder: 'Título, lugar o descripción', fields: ['titulo', 'lugar', 'zona', 'descripcion'], global: ['titulo'] },
  filters: [{ id: 'publico', label: 'Público', type: 'select', options: opciones(PUBLICO) }, { id: 'modalidad', label: 'Modalidad', type: 'select', options: opciones(MODALIDAD) }, { id: 'situacion', label: 'Situación', type: 'select', options: opciones(SITUACION) }, ESTADO, { id: 'conImagen', label: 'Imagen', type: 'select', options: [{ value: '1', label: 'Con imagen' }, { value: '0', label: 'Sin imagen' }] }],
  images: { missing: { id: 'conImagen', value: '0' } },
  card: { title: 'titulo', subtitle: 'fechaHora', image: 'imagen', fields: ['lugar', 'inscripciones'], footer: { field: 'cupo', state: 'situacion', label: '' } },
  shortcuts: [{ module: 'inscripciones', label: 'Inscritos' }],
  related: [{ module: 'inscripciones', filter: 'eventoId', title: 'Inscritos', when: r => !privado(r), show: { detail: 'participante', date: 'fecha' } }, { module: 'invitados', filter: 'eventoId', title: 'Invitados e inscritos', when: privado, show: { detail: 'situacion' } }],
  actions: [{
    id: 'sortear', module: 'inscripciones', icon: 's:star', when: canDraw, label: r => (r['situacion'] === 'sorteado' ? 'Cubrir lugares' : 'Realizar sorteo'),
    load: () => import('./raffle-dialog.component').then(m => m.RaffleDialogComponent),
  }],
  notices: [
    { tone: 'info', title: 'Todavía no se publica', when: r => r['situacion'] === 'programado', text: r => `Los participantes lo verán desde el ${String(r['fechaPublicacion']).split('-').reverse().join('/')}.` },
    { tone: 'info', title: 'Listo para sortear', when: r => r['situacion'] === 'por-sortear' && Number(r['candidatos']) > 0, text: r => `La inscripción cerró con ${Number(r['candidatos']) === 1 ? '1 persona' : `${r['candidatos']} personas`} en el sorteo.` },
    { tone: 'warning', title: 'Nadie se inscribió', when: r => r['situacion'] === 'por-sortear' && !Number(r['inscripciones']), text: () => 'La inscripción cerró sin participantes. Para reabrirla, cambia la fecha del sorteo.' },
    { tone: 'warning', title: 'No hay a quién sortear', when: r => r['situacion'] === 'por-sortear' && !Number(r['candidatos']) && Number(r['inscripciones']) > 0, text: () => 'Las cuentas de prueba y las inactivas no entran en el sorteo. Para reabrir la inscripción, cambia la fecha del sorteo.' },
    { tone: 'warning', title: 'Faltan ganadores', when: r => r['situacion'] === 'sorteado' && Number(r['vacantes']) > 0, text: r => `${Number(r['vacantes']) === 1 ? 'Queda 1 lugar libre' : `Quedan ${r['vacantes']} lugares libres`}. ${Number(r['candidatos']) ? 'Puedes sortearlo entre quienes no salieron elegidos.' : 'Ya no hay inscritos para reemplazar.'}` },
  ],
  columns: [
    { id: 'id', header: 'ID', type: 'number', sortable: true, hidden: true }, { id: 'imagen', header: 'Imagen', type: 'image' }, { id: 'titulo', header: 'Título', sortable: true, cell: { header: 'Evento', image: 'imagen', below: ['lugar'] } }, { id: 'lugar', header: 'Lugar' },
    { id: 'zona', header: 'Distrito', hidden: true }, { id: 'fechaHora', header: 'Fecha y hora', type: 'datetime', sortable: true }, { id: 'fechaFin', header: 'Termina', type: 'datetime', hidden: true, empty: 'Sin hora de fin' }, { id: 'publico', header: 'Público', type: 'state', states: PUBLICO }, { id: 'modalidad', header: 'Modalidad', type: 'state', states: MODALIDAD }, { id: 'situacion', header: 'Situación', type: 'state', states: SITUACION },
    { id: 'inscripciones', header: 'Inscritos', type: 'number', sortable: true, count: { module: 'inscripciones', filter: 'eventoId' } }, { id: 'cupo', header: 'Cupo' }, { id: 'fechaSorteo', header: 'Fecha del sorteo', type: 'datetime', sortable: true, hidden: true, optional: true },
    { id: 'fechaPublicacion', header: 'Se publica', type: 'date', hidden: true, empty: 'Al guardarlo' }, { id: 'pasaHistorial', header: 'Pasa al historial', type: 'date', hidden: true },
    { id: 'descripcion', header: 'Descripción', type: 'note', hidden: true },
  ],
  detail: {
    groups: [
      { title: 'Evento', icon: 's:calendar', section: 'datos', fields: ['descripcion', 'id'] },
      { title: 'Público', icon: 's:users-group-rounded', section: 'publico', fields: ['publico', 'invitadosTotal', 'segmentosInvitados', 'vinesInvitados', 'participantesInvitados'] },
      { title: 'Publicación', icon: 's:eye', section: 'publicacion', fields: ['fechaPublicacion', 'pasaHistorial'] },
      { title: 'Fecha y lugar', icon: 's:map-point', section: 'lugar', fields: ['fechaHora', 'fechaFin', 'lugar', 'direccion', 'zona', 'comoLlegar', 'ubicacion'] },
      { title: 'Inscripción', icon: 's:ticket', section: 'inscripcion', fields: ['situacion', 'modalidad', 'inscripciones', 'cupo', 'maxAcompanantes', 'formatoEntrada', 'fechaSorteo', 'sorteadoEn', 'sorteadoPor'] },
      { title: 'Términos y condiciones', icon: 's:document', section: 'terminos', fields: ['terminos'] },
    ],
    extra: [
      { id: 'direccion', header: 'Dirección', optional: true }, { id: 'comoLlegar', header: 'Cómo llegar', type: 'note', optional: true }, { id: 'ubicacion', header: 'Ubicación en el mapa', type: 'map' },
      { id: 'invitadosTotal', header: 'Personas invitadas', type: 'number', optional: true }, { id: 'personasTotal', header: 'Invitados e inscritos', type: 'number', optional: true },
      { id: 'segmentosInvitados', header: 'Segmentos', type: 'list', optional: true, module: 'catalogos', ref: { module: 'catalogos', id: 'segmentosInvitadosIds' } }, { id: 'vinesInvitados', header: 'VIN elegidos', type: 'number', optional: true, module: 'vin' }, { id: 'participantesInvitados', header: 'Participantes elegidos', type: 'number', optional: true },
       { id: 'maxAcompanantes', header: 'Acompañantes por persona', type: 'number', optional: true }, { id: 'formatoEntrada', header: 'Entrada', type: 'state', states: FORMATO, optional: true },
      { id: 'sorteadoEn', header: 'Se sorteó', type: 'datetime', optional: true }, { id: 'sorteadoPor', header: 'Lo sorteó', optional: true }, { id: 'terminos', header: 'Texto', type: 'note', empty: 'Sin términos y condiciones' },
    ],
  },
  hub: {
    photo: 'imagen', status: 'situacion', facts: ['fechaHora', 'lugar'], counts: [{ field: 'inscripciones', tab: 'inscritos' }, { field: 'personasTotal', tab: 'invitados' }],
    // En un evento privado, los inscritos salen de los invitados: una sola lista dice quién respondió. En uno masivo solo hay inscritos.
    tabs: [
      { id: 'inscritos', label: 'Inscritos', list: { module: 'inscripciones', columns: ['participante', 'codigo', 'situacion', 'acompanantes', 'fecha'], filter: 'situacion', when: r => !privado(r) } },
      { id: 'invitados', label: 'Invitados e inscritos', list: { module: 'invitados', title: 'Invitados e inscritos', columns: ['participante', 'situacion', 'codigo', 'acompanantes', 'origen', 'segmento'], filter: 'situacion', when: privado } },
    ],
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
        { id: 'fechaHora', label: 'Empieza', type: 'datetime', required: true, wide: true, future: true }, { id: 'fechaFin', label: 'Termina', type: 'datetime', required: true, wide: true, after: 'fechaHora', hint: 'Hasta esa hora se ve como «En curso».' }, { id: 'lugar', label: 'Lugar', type: 'text', required: true, maxLength: 100, wide: true, hint: 'Ej. Explanada del estadio.' },
        { id: 'direccion', label: 'Dirección', type: 'text', maxLength: 160, wide: true, hint: 'Calle y número, o una referencia.' },
        { id: 'ubigeo', label: 'Departamento, provincia y distrito', type: 'ubigeo', required: true, wide: true },
        { id: 'ubicacion', label: 'Ubicación en el mapa', type: 'location', centerFrom: 'ubigeo', wide: true, hint: 'También puedes marcar el punto primero: el distrito se completa solo.' },
        { id: 'comoLlegar', label: 'Cómo llegar', type: 'textarea', maxLength: 500, wide: true, hint: 'Puerta de ingreso, estacionamiento o transporte. Servirá para el correo a los inscritos.' },
      ] },
      { id: 'publico', title: 'Público', step: 'Público', fields: [
        { id: 'publico', label: 'Quién puede verlo e inscribirse', type: 'choice', required: true, initial: 'masivo', wide: true, options: [{ value: 'masivo', label: 'Masivo', hint: 'Todos los participantes, de cualquier segmento.' }, { value: 'privado', label: 'Privado', hint: 'Solo los invitados que elijas.' }] },
        { id: 'invitados', label: 'Invitados', type: 'guests', required: true, wide: true, showIf: privado },
      ] },
      { id: 'publicacion', title: 'Publicación', description: 'Cuándo aparece y cuándo se archiva, sin activarlo ni desactivarlo a mano.', step: 'Público', fields: [
        { id: 'fechaPublicacion', label: 'Se publica', type: 'date', before: 'fechaHora', hint: 'Si la dejas vacía, se ve apenas lo guardas.' },
        { id: 'fechaHistorial', label: 'Pasa al historial', type: 'date', after: 'fechaFin', hint: 'Si la dejas vacía, al día siguiente de terminar.' },
      ] },
      { id: 'inscripcion', title: 'Inscripción', step: 'Inscripción', fields: [
        { id: 'modalidad', label: 'Modalidad', type: 'choice', required: true, wide: true, options: [{ value: 'directo', label: 'Entrada directa', hint: 'La reciben al inscribirse, hasta agotar.' }, { value: 'sorteo', label: 'Sorteo', hint: 'Se inscriben y luego se elige a los ganadores al azar.' }] },
        { id: 'fechaSorteo', label: 'Fecha y hora del sorteo', type: 'datetime', required: true, wide: true, future: true, before: 'fechaHora', showIf: es('sorteo'), hint: 'La inscripción cierra en ese momento.' },
        { id: 'ganadores', label: 'Ganadores', type: 'integer', min: 1, max: 100000, required: true, showIf: es('sorteo') },
        { id: 'aforo', label: 'Entradas disponibles', type: 'integer', min: 1, max: 100000, required: true, showIf: es('directo'), hint: 'Los acompañantes también cuentan.' },
        { id: 'maxAcompanantes', label: 'Acompañantes por persona', type: 'integer', min: 0, max: 10, required: true, initial: 0, hint: 'Con 0, la entrada es individual.' },
        { id: 'formatoEntrada', label: 'Formato de la entrada', type: 'choice', required: true, wide: true, initial: 'qr', options: [{ value: 'qr', label: 'QR', hint: 'Se escanea en el ingreso.' }, { value: 'pdf', label: 'PDF', hint: 'Se descarga para llevarlo impreso o en el celular.' }, { value: 'codigo', label: 'Código', hint: 'Se dicta o se escribe en el ingreso.' }] },
      ] },
      { id: 'terminos', title: 'Términos y condiciones', step: 'Inscripción', fields: [{ id: 'terminos', label: 'Términos y condiciones', type: 'textarea', maxLength: 2000, wide: true, hint: 'Una condición por línea.' }] },
    ],
    rules: [
      { field: 'fechaFin', message: 'Debe terminar después de empezar.', valid: v => !v['fechaHora'] || !v['fechaFin'] || String(v['fechaFin']) > String(v['fechaHora']) },
      { field: 'fechaPublicacion', message: 'Debe publicarse antes de que cierre la inscripción.', valid: v => { const close = v['modalidad'] === 'sorteo' ? v['fechaSorteo'] : v['fechaHora']; return !v['fechaPublicacion'] || !close || String(v['fechaPublicacion']) < String(close).slice(0, 10); } },
      { field: 'fechaHistorial', message: 'Debe pasar al historial después de terminar.', valid: v => !v['fechaHistorial'] || !v['fechaFin'] || String(v['fechaHistorial']) > String(v['fechaFin']).slice(0, 10) },
      { field: 'fechaSorteo', message: 'El sorteo debe ser antes del evento.', valid: v => v['modalidad'] !== 'sorteo' || !v['fechaHora'] || String(v['fechaSorteo']) < String(v['fechaHora']) },
    ],
  },
  importer: { note: 'Los eventos nuevos quedan como masivos. Para hacerlos privados, edita cada uno y elige a sus invitados.', template: 'formato-carga-evento', keyOf: v => `${v['titulo']}|${v['fecha']}`, guides: [{ label: 'Distritos', lookup: 'distritos' }], columns: [
    { key: 'titulo', title: 'Título', type: 'text', required: true, maxLength: 80, help: 'Nombre del evento.', example: 'Ruta gastronómica' },
    { key: 'descripcion', title: 'Descripción', type: 'text', required: true, maxLength: 1000, help: 'De qué trata.', example: 'Recorrido con cata y cena.' },
    { key: 'fecha', title: 'Fecha', type: 'date', required: true, help: 'AAAA-MM-DD o dd/mm/aaaa.', example: '2027-02-14' },
    { key: 'hora', title: 'Hora', type: 'text', required: true, maxLength: 5, help: 'hh:mm en 24 horas.', example: '19:30' },
    { key: 'horaFin', title: 'Hora de fin', type: 'text', maxLength: 5, later: true, help: 'hh:mm en 24 horas. Se puede completar después.', example: '22:30' },
    { key: 'fechaFin', title: 'Fecha de fin', type: 'date', help: 'Solo si termina otro día.', example: '' },
    { key: 'fechaPublicacion', title: 'Se publica', type: 'date', help: 'Vacío: apenas se guarda.', example: '' },
    { key: 'fechaHistorial', title: 'Pasa al historial', type: 'date', help: 'Vacío: al día siguiente de terminar.', example: '' },
    { key: 'lugar', title: 'Lugar', type: 'text', required: true, maxLength: 100, help: 'Dónde se realiza.', example: 'Centro de convenciones' },
    { key: 'direccion', title: 'Dirección', type: 'text', maxLength: 160, help: 'Calle y número, o una referencia.', example: 'Av. Principal 123' },
    { key: 'distritoId', title: 'ID distrito', type: 'integer', lookup: 'distritos', required: true, help: 'ID de la lista Distritos (ubigeo).', example: 150122 },
    { key: 'latitud', title: 'Latitud', type: 'text', decimal: true, min: -90, max: 90, help: 'Grados con punto decimal. Va junto con la longitud.', example: '-12.1211' },
    { key: 'longitud', title: 'Longitud', type: 'text', decimal: true, min: -180, max: 180, help: 'Grados con punto decimal.', example: '-77.0297' },
    { key: 'modalidad', title: 'Modalidad', type: 'option', options: ['directo', 'sorteo'], required: true, help: 'directo o sorteo.', example: 'sorteo' },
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
    { id: 'participante', header: 'Participante', sortable: true, ref: { module: 'participantes', id: 'participanteId' }, cell: { below: ['documento'] } }, { id: 'documento', header: 'Documento', hidden: true }, { id: 'email', header: 'Email', hidden: true },
    { id: 'situacion', header: 'Situación', type: 'state', states: INSCRIPCION }, { id: 'acompanantes', header: 'Acompañantes', type: 'number' }, { id: 'entradas', header: 'Entradas', type: 'number', empty: 'Ninguna' },
    { id: 'fecha', header: 'Se inscribió', type: 'datetime', sortable: true }, { id: 'motivo', header: 'Motivo de anulación', hidden: true, optional: true },
  ],
  detail: { groups: [
    { title: 'Inscripción', icon: 's:ticket', fields: ['situacion', 'evento', 'acompanantes', 'entradas', 'fecha', 'motivo'] }, { title: 'Participante', icon: 's:user-rounded', fields: ['participante', 'documento', 'email'] },
  ] },
};

/** Cada persona invitada a un evento privado, una sola vez aunque llegue por varios caminos. Se calcula al consultarlo: quien entra a un segmento invitado queda invitado. Quien se inscribió y ya no está invitado sigue en la lista. */
export const INVITADOS: ResourceDef = {
  module: 'invitados', titulo: 'Invitados e inscritos', singular: 'persona', plural: 'personas', icon: 's:users-group-rounded', view: 'table', sort: { id: 'participante', desc: false },
  search: { placeholder: 'Nombre, documento o VIN', fields: ['participante', 'documento', 'vin'] },
  filters: [
    { id: 'eventoId', label: 'Evento', type: 'select', lookup: 'eventos' }, { id: 'situacion', label: 'Inscripción', type: 'select', options: opciones(RESPUESTA) },
    { id: 'origen', label: 'Invitado por', type: 'select', options: [...opciones(ORIGEN), { value: 'ninguno', label: 'Sin invitación' }], field: 'origenIds' },
  ],
  card: { title: 'participante', initials: true, subtitle: 'evento', fields: ['codigo', 'origen'], footer: { field: 'segmento', state: 'situacion', label: '', empty: '—' } },
  columns: [
    { id: 'participante', header: 'Participante', sortable: true, ref: { module: 'participantes', id: 'participanteId' }, cell: { below: ['documento'] } }, { id: 'evento', header: 'Evento', sortable: true, ref: { module: 'eventos', id: 'eventoId' } }, { id: 'documento', header: 'Documento', hidden: true },
    { id: 'vin', header: 'VIN', module: 'vin', ref: { module: 'vin', id: 'vinId' } }, { id: 'segmento', header: 'Segmento', ref: { module: 'catalogos', id: 'catalogoId' } }, { id: 'origen', header: 'Invitado por', type: 'list' },
    { id: 'situacion', header: 'Inscripción', type: 'state', states: RESPUESTA }, { id: 'codigo', header: 'Código', empty: 'Sin código', ref: { module: 'inscripciones', id: 'inscripcionId' } }, { id: 'acompanantes', header: 'Acompañantes', type: 'number', empty: '—' },
  ],
  detail: { groups: [{ title: 'Invitación', icon: 's:calendar', fields: ['evento', 'origen', 'situacion', 'codigo', 'acompanantes'] }, { title: 'Participante', icon: 's:user-rounded', fields: ['participante', 'documento', 'vin', 'segmento'] }] },
};
