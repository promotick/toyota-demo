import { ResourceDef } from '../../shared/resource/resource.model';
import { ImageSpec } from '../../shared/resource/image-fit';
import { BANNER_BLOQUE, BANNER_SLIDER } from '../image-specs';

/** Los dos tipos de banner llevan los mismos datos: cambian su lugar, su medida y su listado. Cada segmento tiene los suyos, en su propio orden. */
const banners = (d: Pick<ResourceDef, 'module' | 'titulo' | 'nuevo' | 'icon' | 'endpoints'> & { espacio: ImageSpec; lugar: string }): ResourceDef => ({
  module: d.module, titulo: d.titulo, singular: 'banner', plural: 'banners', nuevo: d.nuevo, icon: d.icon, view: 'cards', toggle: true, sort: { id: 'orden', desc: false, by: 'catalogoId' },
  search: { placeholder: 'Nombre del banner', fields: ['nombre'] },
  filters: [{ id: 'catalogoId', label: 'Segmento', type: 'select', lookup: 'catalogos' }, { id: 'conImagen', label: 'Imagen', type: 'select', options: [{ value: '1', label: 'Con imagen' }, { value: '0', label: 'Sin imagen' }] }],
  images: { missing: { id: 'conImagen', value: '0' } },
  card: { title: 'nombre', subtitle: 'catalogo', image: 'imagen', fields: [], meta: 'orden', footer: { field: 'url', label: '', empty: 'Sin enlace' } },
  columns: [
    { id: 'id', header: 'ID', type: 'number', sortable: true }, { id: 'imagen', header: 'Imagen', type: 'image' }, { id: 'nombre', header: 'Nombre', sortable: true, cell: { header: 'Banner', image: 'imagen' } }, { id: 'catalogo', header: 'Segmento', ref: { module: 'catalogos', id: 'catalogoId' } },
    { id: 'orden', header: 'Orden', type: 'number', sortable: true }, { id: 'url', header: 'Enlace', type: 'link' },
  ],
  endpoints: d.endpoints,
  form: { sections: [{ title: 'Datos del banner', fields: [
    { id: 'nombre', label: 'Nombre', type: 'text', required: true, maxLength: 60, wide: true, hint: 'Para reconocerlo en el Admin.' }, { id: 'catalogoId', label: 'Segmento', type: 'select', lookup: 'catalogos', required: true },
    { id: 'orden', label: 'Orden', type: 'integer', min: 1, max: 99, required: true, hint: `${d.lugar}, entre los de su segmento.` },
    { id: 'url', label: 'Enlace', type: 'url', maxLength: 300, wide: true, hint: 'Opcional. Página que se abre al tocar el banner, con https://.' },
    { id: 'imagen', label: 'Imagen', type: 'image', space: d.espacio, required: true, wide: true },
  ] }] },
});
export const BANNERS = banners({ module: 'banners', titulo: 'Banners del slider', nuevo: 'Nuevo banner del slider', icon: 's:gallery', espacio: BANNER_SLIDER, lugar: 'Turno en el slider', endpoints: { save: '/administracion/banners/actualizar-banner' } });
export const BANNERS_BLOQUE = banners({ module: 'banners-bloque', titulo: 'Banners en bloque', nuevo: 'Nuevo banner en bloque', icon: 'l:rows-3', espacio: BANNER_BLOQUE, lugar: 'De arriba hacia abajo' });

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
    { module: 'beneficios', filter: 'catalogoId' }, { module: 'categorias', filter: 'catalogoId' }, { module: 'banners', filter: 'catalogoId', show: { detail: '' } }, { module: 'banners-bloque', filter: 'catalogoId', show: { detail: '' } },
    { module: 'participantes', filter: 'catalogoId' }, { module: 'vin', filter: 'catalogoId', show: { detail: '' } },
  ],
  dependents: [{ module: 'beneficios', filter: 'catalogoId' }, { module: 'banners', filter: 'catalogoId' }, { module: 'banners-bloque', filter: 'catalogoId' }],
  form: { sections: [{ title: 'Datos del segmento', fields: [{ id: 'nombre', label: 'Nombre del segmento', type: 'text', required: true, maxLength: 60, wide: true }] }] },
};
