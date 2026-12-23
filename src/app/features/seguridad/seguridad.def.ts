import { ResourceDef, Row } from '../../shared/resource/resource.model';

const invited = (r: Row) => !!r['estado'] && r['invitacion'] === 'pendiente';

export const USUARIOS: ResourceDef = {
  module: 'usuarios', titulo: 'Usuarios', singular: 'usuario', plural: 'usuarios', nuevo: 'Nuevo usuario', icon: 's:user-rounded', view: 'table', toggle: true, sort: { id: 'nombre', desc: false },
  search: { placeholder: 'Nombre o correo', fields: ['nombre', 'correo'] },
  filters: [{ id: 'rolId', label: 'Rol', type: 'select', lookup: 'roles' }, { id: 'estado', label: 'Estado', type: 'select', options: [{ value: '1', label: 'Activo' }, { value: '0', label: 'Inactivo' }] }, { id: 'invitacion', label: 'Invitación', type: 'select', options: [{ value: 'pendiente', label: 'Pendiente' }, { value: 'aceptada', label: 'Aceptada' }] }],
  pending: { when: r => r['invitacion'] === 'pendiente', look: { tone: 'info', icon: 's:letter', text: 'Invitado' } },
  notices: [{ tone: 'info', title: 'Invitación pendiente', when: invited, text: () => 'Le enviamos un correo para que ingrese y aún no lo hace. Si no lo encuentra, reenvíalo.' }],
  actions: [{ id: 'invitar', icon: 's:letter', label: () => 'Reenviar invitación', when: invited, onCreate: true, load: () => import('./invitation-dialog.component').then(m => m.InvitationDialogComponent) }],
  card: { title: 'nombre', initials: true, subtitle: 'correo', fields: ['rol', 'ultimoIngreso'], footer: { status: true } },
  columns: [{ id: 'nombre', header: 'Nombre', sortable: true, cell: { header: 'Usuario', below: ['correo'] } }, { id: 'correo', header: 'Correo', sortable: true }, { id: 'rol', header: 'Rol', sortable: true, ref: { module: 'roles', id: 'rolId' } }, { id: 'ultimoIngreso', header: 'Último ingreso', type: 'datetime', empty: 'Aún no ingresa', sortable: true }],
  form: { sections: [{ title: 'Datos del usuario', description: 'Al crearlo, recibe un correo con la invitación. Ingresa con un código, sin contraseña.', fields: [
    { id: 'nombre', label: 'Nombre completo', type: 'text', required: true, maxLength: 80 }, { id: 'correo', label: 'Correo', type: 'email', required: true, maxLength: 120, lockedOnEdit: true }, { id: 'rolId', label: 'Rol', type: 'select', lookup: 'roles', required: true },
  ] }] },
};

export const ROLES: ResourceDef = {
  module: 'roles', titulo: 'Roles y permisos', singular: 'rol', plural: 'roles', nuevo: 'Nuevo rol', icon: 's:shield-keyhole', view: 'table', sort: { id: 'id', desc: false },
  search: { placeholder: 'Nombre del rol', fields: ['nombre', 'descripcion'] },
  card: { title: 'nombre', subtitle: 'descripcion', fields: ['usuarios', 'modulos'] },
  related: [{ module: 'usuarios', filter: 'rolId' }],
  columns: [{ id: 'nombre', header: 'Nombre', sortable: true, cell: { header: 'Rol', below: ['descripcion'] } }, { id: 'descripcion', header: 'Descripción', wide: true }, { id: 'usuarios', header: 'Usuarios', type: 'number', count: { module: 'usuarios', filter: 'rolId' } }, { id: 'modulos', header: 'Módulos', type: 'number' }],
  form: { page: true, sections: [
    { title: 'Datos del rol', fields: [{ id: 'nombre', label: 'Nombre del rol', type: 'text', required: true, maxLength: 40 }, { id: 'descripcion', label: 'Descripción', type: 'text', maxLength: 120 }] },
    { title: 'Permisos por módulo', description: 'El menú y el acceso por URL salen de aquí.', fields: [{ id: 'permisos', label: 'Permisos', type: 'permissions', required: true, wide: true }] },
  ] },
};

export const MENUS: ResourceDef = {
  module: 'menus', titulo: 'Menú', singular: 'opción', plural: 'opciones', icon: 's:hamburger-menu', view: 'table', toggle: true, sort: { id: 'orden', desc: false },
  search: { placeholder: 'Opción o grupo', fields: ['nombre', 'grupo'] },
  card: { title: 'nombre', subtitle: 'grupo', meta: 'orden', fields: [], footer: { field: 'url', empty: 'Sin ruta' } },
  columns: [{ id: 'orden', header: 'Orden', type: 'number', sortable: true }, { id: 'nombre', header: 'Opción', sortable: true }, { id: 'grupo', header: 'Grupo', sortable: true }, { id: 'dentroDe', header: 'Se abre desde', empty: 'El menú' }, { id: 'url', header: 'Ruta' }],
  form: { sections: [{ title: 'Datos de la opción', fields: [
    { id: 'nombre', label: 'Nombre en el menú', type: 'text', required: true, maxLength: 40 }, { id: 'grupo', label: 'Grupo', type: 'text', required: true, maxLength: 40 }, { id: 'orden', label: 'Orden', type: 'integer', min: 1, max: 999, required: true }, { id: 'url', label: 'Ruta', type: 'text', required: true, lockedOnEdit: true },
  ] }] },
};
