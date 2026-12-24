import { IconName } from '@zonacards/ui/icon';

export type Metric = 'visitas' | 'activos' | 'beneficios' | 'participantes';
export type Totals = Record<Metric, number>;
export interface DashboardData extends Totals { anterior: Totals & { desde: string; hasta: string } }
export type DailySeries = Record<Metric, number[]>;
export interface DailyData extends DailySeries { dias: number[]; anterior: DailySeries }
export interface Ranked { nombre: string; canjes: number }
export interface TopBenefit { id: number; titulo: string; marca: string; canjes: number }
export interface Breakdown {
  embudo: { registrados: number; completos: number; visitaron: number; canjearon: number };
  beneficios: TopBenefit[]; categorias: Ranked[]; catalogos: Ranked[];
}
export interface Alert { tipo: string; total: number }

export const METRICS: readonly { id: Metric; label: string; icon: IconName }[] = [
  { id: 'visitas', label: 'Visitas', icon: 's:eye' },
  { id: 'activos', label: 'Participantes activos', icon: 's:user-check' },
  { id: 'beneficios', label: 'Beneficios canjeados', icon: 's:gift' },
  { id: 'participantes', label: 'Participantes nuevos', icon: 's:users-group-rounded' },
];

/** Cada aviso abre su listado ya filtrado. Un tipo que el panel no conoce se ignora. */
export const ALERTS: Record<string, { module: string; icon: IconName; text: (n: number) => string; query: Record<string, string> }> = {
  'campanias-por-vencer': { module: 'beneficios', icon: 's:clock-circle', text: n => (n === 1 ? 'campaña termina en 30 días o menos' : 'campañas terminan en 30 días o menos'), query: { 'f.situacion': 'por-vencer', 'f.estado': '1' } },
  'beneficios-sin-stock': { module: 'beneficios', icon: 's:box', text: n => (n === 1 ? 'beneficio activo sin stock' : 'beneficios activos sin stock'), query: { 'f.situacion': 'sin-stock', 'f.estado': '1' } },
  'cupones-por-agotarse': { module: 'reutilizables', icon: 's:ticket', text: n => (n === 1 ? 'cupón reutilizable por agotarse' : 'cupones reutilizables por agotarse'), query: { 'f.disponibilidad': 'por-agotarse' } },
  'beneficios-sin-locales': { module: 'beneficios', icon: 's:shop-2', text: n => (n === 1 ? 'beneficio activo sin locales donde usarlo' : 'beneficios activos sin locales donde usarlos'), query: { 'f.situacion': 'sin-locales', 'f.estado': '1' } },
  'beneficios-sin-canjes': { module: 'beneficios', icon: 's:gift', text: n => (n === 1 ? 'beneficio activo sin canjes en 30 días' : 'beneficios activos sin canjes en 30 días'), query: { 'f.situacion': 'sin-canjes' } },
  'beneficios-incompletos': { module: 'beneficios', icon: 's:document', text: n => (n === 1 ? 'beneficio activo con datos por completar' : 'beneficios activos con datos por completar'), query: { 'f.informacion': 'incompleta', 'f.estado': '1' } },
  'sorteos-pendientes': { module: 'eventos', icon: 's:star', text: n => (n === 1 ? 'sorteo por realizar' : 'sorteos por realizar'), query: { 'f.situacion': 'por-sortear', 'f.estado': '1' } },
  'marcas-sin-logo': { module: 'marcas', icon: 's:shop-2', text: n => (n === 1 ? 'marca activa sin logo' : 'marcas activas sin logo'), query: { 'f.estado': '1', 'f.conLogo': '0' } },
};

const round1 = (n: number) => Math.round(n * 10) / 10;
export const rate = (part: number, total: number) => (total ? round1((part / total) * 100) : 0);
/** Variación en %, con un decimal. Sin base no hay porcentaje que decir. */
export const change = (now: number, before: number) => (before ? round1(((now - before) / before) * 100) : null);
