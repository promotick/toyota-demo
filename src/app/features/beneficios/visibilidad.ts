import { NoticeDef } from '../../shared/resource/resource.model';

/** Beneficios y locales de una marca inactiva conservan su estado, pero el participante no los ve. */
export const OCULTO_POR_MARCA: NoticeDef = {
  tone: 'warning', title: 'No se muestra a los participantes', when: r => !!r['estado'] && !!r['marcaInactiva'], text: r => `Su marca, ${String(r['marca'])}, está inactiva. Volverá a mostrarse al activarla.`,
};
