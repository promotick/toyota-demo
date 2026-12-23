import { NoticeDef } from '../../shared/resource/resource.model';

/** Beneficios y locales de una marca inactiva conservan su estado, pero el participante no los ve. */
export const POR_MARCA = { field: 'marcaInactiva', text: 'Oculto: marca inactiva' };
export const OCULTO_POR_MARCA: NoticeDef = {
  tone: 'warning', title: 'No se muestra a los participantes', when: r => !!r['estado'] && !!r['marcaInactiva'], text: r => `Su marca, ${String(r['marca'])}, está inactiva. Volverá a mostrarse al activarla.`,
  activate: { module: 'marcas', id: 'marcaId', name: 'marca', label: 'Activar marca', effect: 'Sus beneficios y locales activos volverán a mostrarse a los participantes.', denied: 'Pídeselo a alguien que pueda editar marcas.' },
};
