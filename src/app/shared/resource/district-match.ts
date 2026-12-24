import { LatLng } from './field-values';

export interface DistrictPoint { codigo: string; lat?: number; lng?: number }
/** `ok`: el pin puede ser del distrito elegido. `near`: parece de otro de la misma provincia. `away`: es de otra provincia. `nowhere`: no hay ningún distrito cerca. */
export type PinFit = 'ok' | 'near' | 'away' | 'nowhere';
export interface PinMatch<D extends DistrictPoint = DistrictPoint> { fit: PinFit; nearest: D | null }

const RAD = Math.PI / 180;
export function km(a: LatLng, b: LatLng) {
  const h = Math.sin(((b.lat - a.lat) * RAD) / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(((b.lng - a.lng) * RAD) / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(h)));
}
const at = (d: DistrictPoint): LatLng | null => (Number.isFinite(d.lat) && Number.isFinite(d.lng) ? { lat: d.lat!, lng: d.lng! } : null);

/**
 * ¿El pin es del distrito elegido? Solo se conoce el centro de cada distrito, no su borde: cerca del límite no se puede saber.
 * Por eso solo se contradice a la persona cuando el pin está claramente más cerca de otro.
 */
export function matchPin<D extends DistrictPoint>(pin: LatLng, chosen: string | null, districts: readonly D[]): PinMatch<D> {
  let nearest: D | null = null; let best = Infinity; let own = Infinity;
  for (const d of districts) {
    const p = at(d); if (!p) continue; const n = km(pin, p);
    if (n < best) { best = n; nearest = d; } if (d.codigo === chosen) own = n;
  }
  if (!nearest || best > 100) return { fit: 'nowhere', nearest: null };
  if (nearest.codigo === chosen) return { fit: 'ok', nearest };
  if (!chosen) return { fit: 'away', nearest };
  // Sin el centro del elegido no hay con qué comparar.
  if (own === Infinity && districts.some(d => d.codigo === chosen)) return { fit: 'ok', nearest };
  if (nearest.codigo.slice(0, 4) !== chosen.slice(0, 4)) return { fit: own > Math.max(10, best * 3) ? 'away' : 'ok', nearest };
  return { fit: own > Math.max(4, best * 2.5) ? 'near' : 'ok', nearest };
}
