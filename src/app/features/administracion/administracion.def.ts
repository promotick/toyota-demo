import { ResourceDef } from '../../shared/resource/resource.model';

export const BANNERS: ResourceDef = {
  module: 'banners', titulo: 'Banners', singular: 'banner', plural: 'banners', nuevo: 'Nuevo banner', icon: 's:gallery', view: 'cards', toggle: true, sort: { id: 'orden', desc: false },
  search: { placeholder: 'Nombre del banner', fields: ['nombre'] },
  filters: [{ id: 'catalogoId', label: 'Catálogo', type: 'select', lookup: 'catalogos' }],
  card: { title: 'nombre', subtitle: 'catalogo', image: 'imagen', fields: [], meta: 'orden', footer: { field: 'url', empty: 'Sin enlace' } },
  columns: [
    { id: 'id', header: 'ID', type: 'number', sortable: true }, { id: 'imagen', header: 'Imagen', type: 'image' }, { id: 'nombre', header: 'Nombre', sortable: true }, { id: 'catalogo', header: 'Catálogo' },
    { id: 'orden', header: 'Orden', type: 'number', sortable: true }, { id: 'tieneUrl', header: '¿Tiene URL?', type: 'boolean' }, { id: 'url', header: 'URL', type: 'link' }, { id: 'urlExterno', header: '¿URL externo?', type: 'boolean' },
  ],
  endpoints: { save: '/administracion/banners/actualizar-banner' },
  form: { sections: [{ title: 'Datos del banner', fields: [
    { id: 'nombre', label: 'Nombre', type: 'text', required: true, maxLength: 60, hint: 'Para reconocerlo en el Admin.' }, { id: 'catalogoId', label: 'Catálogo', type: 'select', lookup: 'catalogos', required: true },
    { id: 'orden', label: 'Orden', type: 'integer', min: 1, max: 99, required: true }, { id: 'tieneUrl', label: '¿Tiene URL?', type: 'switch' },
    { id: 'url', label: 'URL', type: 'url', required: true, maxLength: 300, showIf: v => v['tieneUrl'] === true },
    { id: 'urlExterno', label: '¿URL externo?', type: 'switch', showIf: v => v['tieneUrl'] === true, hint: 'Actívalo si lleva a un sitio fuera de la plataforma.' },
    { id: 'imagen', label: 'Imagen', type: 'image', required: true, wide: true },
  ] }] },
};

export const CATALOGOS: ResourceDef = {
  module: 'catalogos', titulo: 'Catálogos', singular: 'catálogo', plural: 'catálogos', nuevo: 'Nuevo catálogo', icon: 's:layers', view: 'table', toggle: true, sort: { id: 'id', desc: false },
  search: { placeholder: 'Nombre del catálogo', fields: ['nombre'] },
  card: { title: 'nombre', meta: 'beneficios', fields: [] },
  columns: [{ id: 'id', header: 'ID', type: 'number', sortable: true }, { id: 'nombre', header: 'Nombre', sortable: true }, { id: 'beneficios', header: 'Beneficios', type: 'number', sortable: true }],
  form: { sections: [{ title: 'Datos del catálogo', fields: [{ id: 'nombre', label: 'Nombre de catálogo', type: 'text', required: true, maxLength: 60, wide: true }] }] },
};
