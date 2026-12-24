import { TopBenefit } from '../dashboard/dashboard.model';

/** Cifras acumuladas desde el inicio del programa hasta una fecha. Todo en personas, menos los cupones. */
export interface Cut { fecha: string; registrados: number; completos: number; visitaron: number; canjearon: number; cupones: number }
export interface Interest { nombre: string; visitas: number; canjes: number }
export interface MonthRow { mes: string; registros: number; visitas: number; canjes: number; acumulado: number }
export interface MonthlyReport extends Cut {
  desde: string; anterior: Cut; meses: MonthRow[];
  categorias: Interest[]; segmentos: Interest[]; marcas: Interest[]; beneficios: TopBenefit[];
}

export type CutMetric = Exclude<keyof Cut, 'fecha'>;
