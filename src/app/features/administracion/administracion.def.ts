import { ResourceDef } from '../../shared/resource/resource.model';

export const BANNERS: ResourceDef = {
  module: 'banners', titulo: 'Banners', singular: 'banner', plural: 'banners', nuevo: 'Nuevo banner', icon: 's:gallery', view: 'cards', toggle: true, sort: { id: 'orden', desc: false },
  search: { placeholder: 'Nombre del banner', fields: ['nombre'] },
  filters: [{ id: 'catalogoId', label: 'Catálogo', type: 'select', lookup: 'catalogos' }],
  card: { title: 'nombre', subtitle: 'catalogo', image: 'imagen', fields: [], meta: 'orden', footer: { field: 'url', empty: 'Sin enlace' } },
  columns: [
    { id: 'id', header: 'ID', type: 'number', sortable: true }, { id: 'imagen', header: 'Imagen', type: 'image' }, { id: 'nombre', header: 'Nombre', sortable: true, cell: { header: 'Banner', image: 'imagen' } }, { id: 'catalogo', header: 'Catálogo', ref: { module: 'catalogos', id: 'catalogoId' } },
    { id: 'orden', header: 'Orden', type: 'number', sortable: true }, { id: 'url', header: 'Enlace', type: 'link' },
  ],
  endpoints: { save: '/administracion/banners/actualizar-banner' },
  form: { sections: [{ title: 'Datos del banner', fields: [
    { id: 'nombre', label: 'Nombre', type: 'text', required: true, maxLength: 60, hint: 'Para reconocerlo en el Admin.' }, { id: 'catalogoId', label: 'Catálogo', type: 'select', lookup: 'catalogos', required: true },
    { id: 'orden', label: 'Orden', type: 'integer', min: 1, max: 99, required: true },
    { id: 'url', label: 'Enlace', type: 'url', maxLength: 300, wide: true, hint: 'Opcional. Página que se abre al tocar el banner, con https://.' },
    { id: 'imagen', label: 'Imagen', type: 'image', required: true, wide: true },
  ] }] },
};

export const CATALOGOS: ResourceDef = {
  module: 'catalogos', titulo: 'Catálogos', singular: 'catálogo', plural: 'catálogos', nuevo: 'Nuevo catálogo', icon: 's:layers', view: 'table', toggle: true, sort: { id: 'id', desc: false },
  search: { placeholder: 'Nombre del catálogo', fields: ['nombre'] },
  card: { title: 'nombre', meta: 'beneficios', fields: [] },
  columns: [{ id: 'id', header: 'ID', type: 'number', sortable: true }, { id: 'nombre', header: 'Nombre', sortable: true }, { id: 'beneficios', header: 'Beneficios', type: 'number', sortable: true, count: { module: 'beneficios', filter: 'catalogoId' } }],
  related: [
    { module: 'beneficios', filter: 'catalogoId' }, { module: 'categorias', filter: 'catalogoId' }, { module: 'banners', filter: 'catalogoId', show: { detail: '' } },
    { module: 'participantes', filter: 'catalogoId' }, { module: 'vin', filter: 'catalogoId', show: { detail: '' } },
  ],
  dependents: [{ module: 'beneficios', filter: 'catalogoId' }, { module: 'banners', filter: 'catalogoId' }],
  form: { sections: [{ title: 'Datos del catálogo', fields: [{ id: 'nombre', label: 'Nombre de catálogo', type: 'text', required: true, maxLength: 60, wide: true }] }] },
};
