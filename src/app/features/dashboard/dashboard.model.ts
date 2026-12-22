import { IconName } from '@zonacards/ui/icon';

/** Lo que mide el servidor. La tasa de canje se calcula aquí con visitas y canjes. */
export type Measure = 'visitas' | 'activos' | 'beneficios' | 'descuento' | 'participantes';
export type Metric = Measure | 'tasa';
export type Totals = Record<Measure, number>;
export interface DashboardData extends Totals { anterior: Totals & { desde: string; hasta: string } }
export type DailySeries = Record<Measure, number[]>;
export interface DailyData extends DailySeries { dias: number[]; anterior: DailySeries }
export interface Ranked { nombre: string; canjes: number }
export interface TopBenefit { id: number; titulo: string; marca: string; canjes: number; visitas: number }
export interface Breakdown {
  embudo: { registrados: number; visitaron: number; canjearon: number };
  beneficios: TopBenefit[]; categorias: Ranked[]; catalogos: Ranked[];
  /** Visitas por hora: una fila por día de la semana, de lunes a domingo, desde la hora `desde`. */
  horas: { desde: number; dias: number[][] };
}
export interface Alert { tipo: string; total: number }

export const METRICS: readonly { id: Metric; label: string; icon: IconName; format?: 'money' | 'percent' }[] = [
  { id: 'visitas', label: 'Visitas', icon: 's:eye' },
  { id: 'activos', label: 'Participantes activos', icon: 's:user-check' },
  { id: 'beneficios', label: 'Beneficios canjeados', icon: 's:gift' },
  { id: 'tasa', label: 'Tasa de canje', icon: 's:chart-2', format: 'percent' },
  { id: 'descuento', label: 'Descuento otorgado', icon: 's:wallet-money', format: 'money' },
  { id: 'participantes', label: 'Participantes nuevos', icon: 's:users-group-rounded' },
];

/** Cada aviso abre su listado ya filtrado. Un tipo que el panel no conoce se ignora. */
export const ALERTS: Record<string, { module: string; icon: IconName; text: (n: number) => string; query: Record<string, string> }> = {
  'campanias-por-vencer': { module: 'beneficios', icon: 's:clock-circle', text: n => (n === 1 ? 'campaña termina en 30 días o menos' : 'campañas terminan en 30 días o menos'), query: { 'f.situacion': 'por-vencer', 'f.estado': '1' } },
  'cupones-por-agotarse': { module: 'reutilizables', icon: 's:ticket', text: n => (n === 1 ? 'cupón reutilizable por agotarse' : 'cupones reutilizables por agotarse'), query: { 'f.disponibilidad': 'por-agotarse' } },
  'beneficios-sin-canjes': { module: 'beneficios', icon: 's:gift', text: n => (n === 1 ? 'beneficio activo sin canjes en 30 días' : 'beneficios activos sin canjes en 30 días'), query: { 'f.situacion': 'sin-canjes' } },
  'beneficios-incompletos': { module: 'beneficios', icon: 's:document', text: n => (n === 1 ? 'beneficio activo con datos por completar' : 'beneficios activos con datos por completar'), query: { 'f.informacion': 'incompleta', 'f.estado': '1' } },
  'sorteos-pendientes': { module: 'eventos', icon: 's:star', text: n => (n === 1 ? 'sorteo por realizar' : 'sorteos por realizar'), query: { 'f.situacion': 'por-sortear', 'f.estado': '1' } },
  'marcas-sin-logo': { module: 'marcas', icon: 's:shop-2', text: n => (n === 1 ? 'marca activa sin logo' : 'marcas activas sin logo'), query: { 'f.estado': '1', 'f.conLogo': '0' } },
};

const round1 = (n: number) => Math.round(n * 10) / 10;
export const rate = (part: number, total: number) => (total ? round1((part / total) * 100) : 0);
export const totalOf = (t: Totals, m: Metric) => (m === 'tasa' ? rate(t.beneficios, t.visitas) : t[m]);
export const seriesOf = (s: DailySeries, m: Metric) => (m === 'tasa' ? s.visitas.map((v, i) => rate(s.beneficios[i] ?? 0, v)) : s[m]);
/** Variación en %, con un decimal. Sin base no hay porcentaje que decir. */
export const change = (now: number, before: number) => (before ? round1(((now - before) / before) * 100) : null);

const DAYS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
export const DAYS_SHORT = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
/** Día de la semana con más visitas en promedio: en un mes no todos los días se repiten las mismas veces. */
export function busiestDay(rows: readonly (readonly number[])[], month: string, days: number): string | null {
  const first = (new Date(`${month}-01T00:00:00Z`).getUTCDay() + 6) % 7;
  const times = Array<number>(7).fill(0);
  for (let i = 0; i < days; i++) times[(first + i) % 7]++;
  const avg = rows.map((r, i) => (times[i] ? r.reduce((a, b) => a + b, 0) / times[i] : 0));
  const max = Math.max(0, ...avg);
  return max ? DAYS[avg.indexOf(max)] : null;
}
