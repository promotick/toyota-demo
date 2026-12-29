import { FieldDef, ResourceDef } from '../../shared/resource/resource.model';
import { VIGENCIAS } from '../beneficios/beneficios.def';
import { ESTILOS_ETIQUETA } from '../beneficios/oferta';

const ALCANCE = [{ value: 'total', label: 'En todo el programa', hint: 'Suma sus cupones de todos los beneficios.' }, { value: 'marca', label: 'Por cada marca', hint: 'Puede tener cupones de varias marcas a la vez.' }, { value: 'beneficio', label: 'Por cada beneficio', hint: 'Cada beneficio lleva su propia cuenta.' }] as const;
const INGRESO = [{ value: 'app', label: 'Desde la app, sin formulario' }, { value: 'documento', label: 'Con documento de identidad' }] as const;
const conDocumento = (v: Record<string, unknown>) => v['ingreso'] === 'documento';
const names = (o: readonly { value: string; label: string }[]) => Object.fromEntries(o.map(x => [x.value, { label: x.label, tone: 'neutral' as const, icon: 's:info-circle' as const }]));

const IDENTIDAD: readonly FieldDef[] = [
  { id: 'nombre', label: 'Nombre del programa', type: 'text', required: true, maxLength: 60 },
  { id: 'color', label: 'Color principal', type: 'color', required: true, hint: 'Botones y enlaces, con texto blanco.' },
  { id: 'imagenLogo', label: 'Logo', type: 'image', wide: true, hint: 'PNG o WebP con fondo transparente. Sin logo se muestra el nombre.' },
];
const PORTADA: readonly FieldDef[] = [
  { id: 'bienvenida', label: 'Texto de bienvenida', type: 'text', required: true, maxLength: 80, wide: true, hint: 'Va debajo de «¡Hola, nombre!».' },
  { id: 'etiquetaDescuento', label: 'Etiqueta de los descuentos', type: 'choice', options: ESTILOS_ETIQUETA, required: true, initial: 'off', wide: true, hint: 'Cambia en todos los beneficios, salvo los que tienen un texto propio.' },
  { id: 'verBanners', label: 'Slider de banners', type: 'switch', initial: true, module: 'banners' }, { id: 'verBannersBloque', label: 'Banners en bloque', type: 'switch', initial: true, module: 'banners-bloque' },
  { id: 'verMarcas', label: 'Marcas participantes', type: 'switch', initial: true, module: 'marcas' },
  { id: 'verEventos', label: 'Eventos', type: 'switch', initial: true, module: 'eventos' }, { id: 'verAyuda', label: 'Ayuda', type: 'switch', initial: true, module: 'preguntas' },
  { id: 'verEspeciales', label: 'Beneficios especiales', type: 'switch', initial: true },
  { id: 'especialesTitulo', label: 'Título de los especiales', type: 'text', required: true, maxLength: 60, showIf: v => v['verEspeciales'] === true },
  { id: 'especialesTexto', label: 'Texto de los especiales', type: 'text', maxLength: 80, showIf: v => v['verEspeciales'] === true },
];
const OTROS = [{ value: 'ocultar', label: 'No se muestra', hint: 'Cada participante ve solo los de su segmento.' }, { value: 'bloquear', label: 'Se muestra bloqueado', hint: 'Ve los demás con un candado, sin poder abrirlos.' }] as const;
const SEGMENTOS: readonly FieldDef[] = [
  {
    id: 'otrosSegmentos', label: 'Beneficios de otros segmentos', type: 'choice', options: OTROS, required: true, initial: 'ocultar', wide: true, module: 'catalogos',
  },
];
const CUPONES: readonly FieldDef[] = [
  { id: 'cuponVigencia', label: 'Vigencia inicial', type: 'integer', min: 1, max: 720, required: true, hint: 'La que traen los beneficios nuevos. Los demás no cambian.' },
  { id: 'cuponVigenciaUnidad', label: 'Vigencia, unidad', type: 'select', options: VIGENCIAS, required: true },
  { id: 'cuponesActivos', label: 'Cupones activos por persona', type: 'integer', min: 1, max: 99, required: true, hint: 'Cuántos puede tener sin usar a la vez.' },
  { id: 'cuponesAlcance', label: 'El límite se cuenta', type: 'choice', options: ALCANCE, required: true, wide: true },
  { id: 'cuponPrefijo', label: 'Prefijo del código', type: 'text', required: true, maxLength: 4, pattern: { regex: /^[A-Z]{2,4}$/, message: 'Usa de 2 a 4 letras mayúsculas, ej. TY.' }, hint: 'TY genera códigos como TY-8K2M. Los ya emitidos no cambian.' },
  { id: 'stockBajo', label: 'Avisar pocas unidades desde', type: 'integer', min: 0, max: 999, required: true, hint: 'Con 20 o menos se ve «¡Quedan 20!». Con 0 no se avisa.' },
];
const ACCESO: readonly FieldDef[] = [
  { id: 'ingreso', label: 'Cómo se ingresa', type: 'choice', options: INGRESO, required: true, wide: true }, { id: 'sesionMinutos', label: 'Duración de la sesión, en minutos', type: 'integer', min: 5, max: 1440, required: true },
  { id: 'intentosMax', label: 'Intentos antes de bloquear', type: 'integer', min: 3, max: 10, required: true, initial: 5, showIf: conDocumento }, { id: 'bloqueoMinutos', label: 'Duración del bloqueo, en minutos', type: 'integer', min: 1, max: 1440, required: true, initial: 15, showIf: conDocumento },
  { id: 'vinPlazoDias', label: 'Plazo para completar el VIN, en días', type: 'integer', min: 0, max: 365, required: true, initial: 30, module: 'vin', rule: 'vinObligatorio', hint: 'Se cuenta desde el próximo ingreso de quien no lo tiene. Después no entra hasta completarlo. Con 0 se le pide de inmediato.' },
];

const LISTAS: readonly FieldDef[] = [{ id: 'diasSinIngreso', label: 'Días sin ingresar', type: 'integer', min: 7, max: 365, required: true, initial: 60, hint: 'Desde cuántos días sin entrar aparece un participante en la lista.' }];
const DOMINIO = '[a-z0-9-]+(\\.[a-z0-9-]+)+';
const PRUEBAS: readonly FieldDef[] = [
  { id: 'dominiosPrueba', label: 'Dominios de correo', type: 'text', maxLength: 200, wide: true, pattern: { regex: new RegExp(`^\\s*${DOMINIO}(\\s*,\\s*${DOMINIO})*\\s*$`, 'i'), message: 'Escribe solo dominios, separados con comas, ej. empresa.com, agencia.pe.' }, hint: 'Lo que va después de la @. Si son varios, sepáralos con comas.' },
];

/**
 * Lo que la plataforma muestra y aplica, y que se cambia sin publicar una versión nueva. Es un solo registro, siempre con ID 1.
 * No confundir con `config/program.json`, que define este panel.
 */
export const PROGRAMA: ResourceDef = {
  module: 'programa', titulo: 'Configuración del programa', singular: 'configuración', plural: 'configuraciones', icon: 's:tuning-2', view: 'table', sort: { id: 'nombre', desc: false },
  search: { placeholder: '', fields: ['nombre'] }, card: { title: 'nombre', fields: [] },
  columns: [
    { id: 'nombre', header: 'Nombre del programa', sortable: true }, { id: 'color', header: 'Color principal' }, { id: 'bienvenida', header: 'Texto de bienvenida' }, { id: 'etiquetaDescuento', header: 'Etiqueta de los descuentos', type: 'state', states: names(ESTILOS_ETIQUETA) },
    ...PORTADA.filter(f => f.type === 'switch').map(f => ({ id: f.id, header: f.label, type: 'boolean' as const, module: f.module })), { id: 'especialesTitulo', header: 'Título de los especiales' }, { id: 'especialesTexto', header: 'Texto de los especiales' },
    { id: 'otrosSegmentos', header: 'Beneficios de otros segmentos', type: 'state', states: names(OTROS), module: 'catalogos' },
    { id: 'cuponVigenciaTexto', header: 'Vigencia inicial del cupón' }, { id: 'cuponesActivos', header: 'Cupones activos por persona', type: 'number' }, { id: 'cuponesAlcance', header: 'El límite se cuenta', type: 'state', states: names(ALCANCE) },
    { id: 'cuponPrefijo', header: 'Prefijo del código' }, { id: 'stockBajo', header: 'Avisar pocas unidades desde', type: 'number' },
    { id: 'ingreso', header: 'Cómo se ingresa', type: 'state', states: names(INGRESO) }, { id: 'sesionMinutos', header: 'Duración de la sesión, en minutos', type: 'number' }, { id: 'intentosMax', header: 'Intentos antes de bloquear', type: 'number' }, { id: 'bloqueoMinutos', header: 'Duración del bloqueo, en minutos', type: 'number' }, { id: 'vinPlazoDias', header: 'Plazo para completar el VIN, en días', type: 'number', module: 'vin', rule: 'vinObligatorio' }, { id: 'diasSinIngreso', header: 'Días sin ingresar', type: 'number' }, { id: 'dominiosPrueba', header: 'Dominios de cuentas de prueba' },
  ],
  detail: { groups: [
    { title: 'Identidad', icon: 's:gallery', fields: ['nombre', 'color'] },
    { title: 'Portada y secciones', icon: 's:layers', fields: ['bienvenida', 'etiquetaDescuento', ...PORTADA.filter(f => f.type === 'switch').map(f => f.id), 'especialesTitulo', 'especialesTexto'] },
    { title: 'Segmentos', icon: 's:users-group-rounded', fields: ['otrosSegmentos'] },
    { title: 'Cupones', icon: 's:ticket', fields: ['cuponVigenciaTexto', 'cuponesActivos', 'cuponesAlcance', 'cuponPrefijo', 'stockBajo'] },
    { title: 'Acceso', icon: 's:shield-keyhole', fields: ['ingreso', 'sesionMinutos', 'intentosMax', 'bloqueoMinutos', 'vinPlazoDias'] },
    { title: 'Listas para comunicar', icon: 's:plain', fields: ['diasSinIngreso'] },
    { title: 'Cuentas de prueba', icon: 's:users-group-rounded', fields: ['dominiosPrueba'] },
  ] },
  form: {
    page: true,
    preview: () => import('./program-preview.component').then(m => m.ProgramPreviewComponent),
    sections: [
      { title: 'Identidad', description: 'Cómo se presenta la plataforma.', fields: IDENTIDAD },
      { title: 'Portada y secciones', description: 'Una sección apagada no se muestra; sus datos se conservan.', fields: PORTADA },
      { title: 'Segmentos', description: 'Qué ve cada participante de los segmentos que no son el suyo.', fields: SEGMENTOS },
      { title: 'Cupones', fields: CUPONES },
      { title: 'Acceso', description: 'Cómo entran los participantes a la plataforma, no a este panel.', fields: ACCESO },
      { title: 'Listas para comunicar', description: 'A quién conviene escribirle para que vuelva.', fields: LISTAS },
      { title: 'Cuentas de prueba', description: 'Los participantes con estos correos no se cuentan en el Dashboard ni en los reportes y no entran en los sorteos. Siguen en Participantes y pueden usar la plataforma.', fields: PRUEBAS },
    ],
    rules: [{ field: 'cuponVigencia', message: 'En días, como máximo 365.', valid: v => v['cuponVigenciaUnidad'] !== 'dias' || Number(v['cuponVigencia']) <= 365 }],
  },
};
