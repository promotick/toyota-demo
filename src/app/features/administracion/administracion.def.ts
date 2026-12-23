import { ColumnDef, ResourceDef } from '../../shared/resource/resource.model';
import { BANNER, BANNER_EXTERIOR } from '../image-specs';

const UBICACION: NonNullable<ColumnDef['states']> = { dentro: { label: 'Dentro de la webview', tone: 'info', icon: 's:smartphone' }, fuera: { label: 'Fuera de la webview', tone: 'neutral', icon: 's:link' } };
const UBICACIONES = Object.entries(UBICACION).map(([value, x]) => ({ value, label: x.label }));

export const BANNERS: ResourceDef = {
  module: 'banners', titulo: 'Banners', singular: 'banner', plural: 'banners', nuevo: 'Nuevo banner', icon: 's:gallery', view: 'cards', toggle: true, sort: { id: 'orden', desc: false },
  search: { placeholder: 'Nombre del banner', fields: ['nombre'] },
  filters: [{ id: 'ubicacion', label: 'Dónde se muestra', type: 'select', options: UBICACIONES }, { id: 'catalogoId', label: 'Segmento', type: 'select', lookup: 'catalogos' }, { id: 'conImagen', label: 'Imagen', type: 'select', options: [{ value: '1', label: 'Con imagen' }, { value: '0', label: 'Sin imagen' }] }],
  images: { missing: { id: 'conImagen', value: '0' } },
  card: { title: 'nombre', subtitle: 'catalogo', image: 'imagen', fields: [], meta: 'orden', footer: { field: 'url', state: 'ubicacion', label: '', empty: 'Sin enlace' } },
  columns: [
    { id: 'id', header: 'ID', type: 'number', sortable: true }, { id: 'imagen', header: 'Imagen', type: 'image' }, { id: 'nombre', header: 'Nombre', sortable: true, cell: { header: 'Banner', image: 'imagen' } }, { id: 'catalogo', header: 'Segmento', ref: { module: 'catalogos', id: 'catalogoId' } },
    { id: 'ubicacion', header: 'Dónde se muestra', type: 'state', states: UBICACION }, { id: 'orden', header: 'Orden', type: 'number', sortable: true }, { id: 'url', header: 'Enlace', type: 'link' },
  ],
  endpoints: { save: '/administracion/banners/actualizar-banner' },
  form: { sections: [{ title: 'Datos del banner', fields: [
    { id: 'nombre', label: 'Nombre', type: 'text', required: true, maxLength: 60, hint: 'Para reconocerlo en el Admin.' }, { id: 'ubicacion', label: 'Dónde se muestra', type: 'choice', required: true, wide: true, options: [{ value: 'dentro', label: 'Dentro de la webview', hint: 'Imagen 16:7.' }, { value: 'fuera', label: 'Fuera de la webview', hint: 'Imagen 7:5.' }] }, { id: 'catalogoId', label: 'Segmento', type: 'select', lookup: 'catalogos', required: true },
    { id: 'orden', label: 'Orden', type: 'integer', min: 1, max: 99, required: true, hint: 'Entre los que se muestran en el mismo lugar.' },
    { id: 'url', label: 'Enlace', type: 'url', maxLength: 300, wide: true, hint: 'Opcional. Página que se abre al tocar el banner, con https://.' },
    { id: 'imagen', label: 'Imagen', type: 'image', space: BANNER, spaces: { field: 'ubicacion', by: { dentro: BANNER, fuera: BANNER_EXTERIOR } }, required: true, wide: true },
  ] }] },
};

/** Pantalla Ayuda de la plataforma. Los términos y condiciones son una pregunta más. */
export const PREGUNTAS: ResourceDef = {
  module: 'preguntas', titulo: 'Preguntas frecuentes', singular: 'pregunta', plural: 'preguntas', nuevo: 'Nueva pregunta', icon: 's:question-circle', view: 'table', toggle: true, sort: { id: 'orden', desc: false },
  search: { placeholder: 'Pregunta o respuesta', fields: ['pregunta', 'respuesta'], global: ['pregunta'] },
  filters: [{ id: 'estado', label: 'Estado', type: 'select', options: [{ value: '1', label: 'Activo' }, { value: '0', label: 'Inactivo' }] }],
  card: { title: 'pregunta', meta: 'orden', fields: [], footer: { field: 'respuesta', label: '', empty: 'Sin respuesta' } },
  columns: [
    { id: 'pregunta', header: 'Pregunta', sortable: true, wide: true }, { id: 'id', header: 'ID', type: 'number', sortable: true, hidden: true },
    { id: 'respuesta', header: 'Respuesta', type: 'html' }, { id: 'orden', header: 'Orden', type: 'number', sortable: true },
  ],
  form: { sections: [{ title: 'Datos de la pregunta', fields: [
    { id: 'pregunta', label: 'Pregunta', type: 'text', required: true, maxLength: 120, wide: true },
    { id: 'respuesta', label: 'Respuesta', type: 'richtext', required: true, maxLength: 2000, wide: true, hint: 'Lo que pegues de Word o de una web conserva sus listas, enlaces y negritas.' },
    { id: 'orden', label: 'Orden', type: 'integer', min: 1, max: 99, required: true, hint: 'Posición en la pantalla Ayuda.' },
  ] }] },
};

export const CATALOGOS: ResourceDef = {
  module: 'catalogos', titulo: 'Segmentos', singular: 'segmento', plural: 'segmentos', nuevo: 'Nuevo segmento', icon: 's:layers', view: 'table', toggle: true, sort: { id: 'id', desc: false },
  search: { placeholder: 'Nombre del segmento', fields: ['nombre'] },
  card: { title: 'nombre', meta: 'beneficios', fields: [] },
  columns: [{ id: 'id', header: 'ID', type: 'number', sortable: true }, { id: 'nombre', header: 'Nombre', sortable: true }, { id: 'beneficios', header: 'Beneficios', type: 'number', sortable: true, count: { module: 'beneficios', filter: 'catalogoId' } }],
  related: [
    { module: 'beneficios', filter: 'catalogoId' }, { module: 'categorias', filter: 'catalogoId' }, { module: 'banners', filter: 'catalogoId', show: { detail: '' } },
    { module: 'participantes', filter: 'catalogoId' }, { module: 'vin', filter: 'catalogoId', show: { detail: '' } },
  ],
  dependents: [{ module: 'beneficios', filter: 'catalogoId' }, { module: 'banners', filter: 'catalogoId' }],
  form: { sections: [{ title: 'Datos del segmento', fields: [{ id: 'nombre', label: 'Nombre del segmento', type: 'text', required: true, maxLength: 60, wide: true }] }] },
};
