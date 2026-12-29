import { TopBenefit } from '../dashboard/dashboard.model';

/** Cifras acumuladas desde el inicio del programa hasta una fecha. Todo en personas, menos los cupones y las visitas a beneficios. */
export interface Cut { fecha: string; registrados: number; completos: number; visitaron: number; canjearon: number; cupones: number; visitas: number }
export interface Interest { nombre: string; visitas: number; canjes: number }
export interface MonthRow { mes: string; registros: number; visitas: number; canjes: number; acumulado: number }
/** `texto` es HTML con formato. `version` evita pisar lo que otra persona guardó mientras tanto. */
export interface Recommendations { mes: string; texto: string; version: number; actualizadoEn: string; actualizadoPor: string }
export const MAX_RECOMMENDATIONS = 5000;
export interface MonthlyReport extends Cut {
  desde: string; anterior: Cut; meses: MonthRow[];
  /** Las del mes del corte y las últimas de un mes anterior, para partir de ellas. */
  recomendaciones: Recommendations | null; recomendacionesPrevias: Recommendations | null;
  categorias: Interest[]; segmentos: Interest[]; marcas: Interest[]; beneficios: TopBenefit[];
}

export type CutMetric = Exclude<keyof Cut, 'fecha' | 'visitas'>;
