import { HttpClient, httpResource } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { downloadBlob, exportFileName, MIME } from '@zonacards/ui/core';
import { firstValueFrom } from 'rxjs';
import { PROGRAM } from '../../core/config/program-config';
import { FormatService } from '../../core/format/format.service';
import { ActivitySummary, BatchResult, BulkResult, ImageAssignment, ImageMatch, Guests, GuestCount, GuestFile, Impact, ImportSummary, ListResponse, LookupName, LookupOption, RelatedGroup, ResourceDef, ResourceQuery, Row } from './resource.model';
import { Photo } from './rich-text';
import { endpointsOf, toExportParams, toListBody } from './resource.util';

/** A la API solo viajan los IDs. */
const guestIds = (g: Guests) => ({ segmentos: g.segmentos, vines: g.vines.map(x => x.id), participantes: g.participantes.map(x => x.id) });

/** Única puerta HTTP de los recursos. Si el backend cambia de contrato, se adapta aquí y no en las pantallas. */
@Injectable({ providedIn: 'root' })
export class ResourceApi {
  private readonly http = inject(HttpClient);
  private readonly fmt = inject(FormatService);
  private readonly base = inject(PROGRAM).api.base;

  /** Listado reactivo: cancela la petición anterior al cambiar la consulta. Sin consulta no pide nada. Se llama en un contexto de inyección. */
  list(def: () => ResourceDef, query: () => ResourceQuery | undefined) {
    return httpResource<ListResponse>(() => { const q = query(); return q && { url: endpointsOf(def(), this.base).list, method: 'POST', body: toListBody(q) }; });
  }
  lookup(name: () => LookupName | undefined) {
    return httpResource<LookupOption[]>(() => { const n = name(); return n ? `${this.base}/opciones/${n}` : undefined; }, { defaultValue: [] });
  }
  lookupOnce(name: LookupName) { return firstValueFrom(this.http.get<LookupOption[]>(`${this.base}/opciones/${name}`)); }

  /** Ficha completa, actividad y relacionados de un registro. Se llaman en un contexto de inyección; sin id no piden nada. */
  record(def: () => ResourceDef, id: () => number | undefined) { return httpResource<Row>(() => { const i = id(); return i === undefined ? undefined : endpointsOf(def(), this.base).detail(i); }); }
  activity(def: () => ResourceDef, id: () => number) { return httpResource<ActivitySummary>(() => endpointsOf(def(), this.base).activity(id())); }
  related(def: () => ResourceDef, id: () => number) { return httpResource<RelatedGroup[]>(() => endpointsOf(def(), this.base).related(id())); }

  get(def: Pick<ResourceDef, 'module' | 'endpoints'>, id: number) { return firstValueFrom(this.http.get<Row>(endpointsOf(def, this.base).detail(id))); }
  save(def: ResourceDef, body: Record<string, unknown>) { return firstValueFrom(this.http.post<{ id: number }>(endpointsOf(def, this.base).save, body)); }
  /** `also`: módulos cuyos registros dependientes se desactivan también. */
  toggle(def: ResourceDef, id: number, activo: boolean, also: readonly string[] = []) {
    return firstValueFrom(this.http.post<void>(endpointsOf(def, this.base).toggle, { id, estado: activo ? 1 : 0, ...(also.length ? { incluir: also } : {}) }));
  }
  toggleMany(def: ResourceDef, ids: readonly number[], activo: boolean, also: readonly string[] = []) {
    return firstValueFrom(this.http.post<BulkResult>(endpointsOf(def, this.base).toggleMany, { ids, estado: activo ? 1 : 0, ...(also.length ? { incluir: also } : {}) }));
  }
  cancel(def: ResourceDef, ids: readonly number[], motivo: string) { return firstValueFrom(this.http.post<BulkResult>(endpointsOf(def, this.base).cancel, { ids, motivo })); }
  /** Sin motivo solo revisa cuántos se anularían. */
  cancelBatch(def: ResourceDef, lote: number, motivo?: string) { return firstValueFrom(this.http.post<BatchResult>(endpointsOf(def, this.base).cancelBatch, motivo ? { lote, motivo } : { lote, validar: true })); }
  impact(def: ResourceDef, ids: readonly number[]) { return firstValueFrom(this.http.post<Impact[]>(endpointsOf(def, this.base).impact, { ids })); }
  /** Segundo envío, como en el Admin anterior: primero los datos y luego las imágenes con el id. */
  uploadImages(def: ResourceDef, id: number, files: Record<string, File | readonly Photo[]>) {
    const body = new FormData();
    body.set('id', String(id));
    for (const [k, f] of Object.entries(files)) {
      if (f instanceof File) { body.set(k, f, f.name); continue; }
      // Una galería va completa y en orden: las fotos que siguen, por su dirección; las nuevas, por el nombre de su archivo.
      body.set(k, JSON.stringify(f.map(({ src, alt }, i) => { if (typeof src === 'string') return { url: src, alt }; body.set(`${k}.${i}`, src, src.name); return { archivo: `${k}.${i}`, alt }; })));
    }
    return firstValueFrom(this.http.post<void>(endpointsOf(def, this.base).images, body));
  }
  matchImages(def: ResourceDef, nombres: readonly string[]) { return firstValueFrom(this.http.post<{ resultados: ImageMatch[] }>(endpointsOf(def, this.base).matchImages, { archivos: nombres })); }
  openArchive(def: ResourceDef, file: File) { const body = new FormData(); body.set('archivo', file, file.name); return firstValueFrom(this.http.post<{ archivos: string[] }>(endpointsOf(def, this.base).openArchive, body)); }
  uploadArchive(def: ResourceDef, file: File, list: readonly ImageAssignment[]) {
    const body = new FormData(); body.set('archivo', file, file.name); body.set('asignaciones', JSON.stringify(list));
    return firstValueFrom(this.http.post<{ resultados: { nombre: string; ok: boolean; mensaje: string }[]; aviso?: string }>(endpointsOf(def, this.base).uploadArchive, body));
  }
  /** Cuántas personas suman esos invitados, sin repetir. `id`: el evento que se edita. */
  countGuests(g: Guests, id: number | null) { return firstValueFrom(this.http.post<GuestCount>(`${this.base}/beneficios/eventos/contar-invitados`, { invitados: guestIds(g), eventoId: id })); }
  readGuests(file: File) { const body = new FormData(); body.set('excelfile', file, file.name); return firstValueFrom(this.http.post<GuestFile>(`${this.base}/beneficios/eventos/leer-invitados`, body)); }
  listOnce(def: Pick<ResourceDef, 'module' | 'endpoints'>, q: ResourceQuery) { return firstValueFrom(this.http.post<ListResponse>(endpointsOf(def, this.base).list, toListBody(q))); }
  /** Con `review` el servidor revisa el archivo y no guarda nada. */
  async importXlsx(def: ResourceDef, file: File, review: boolean): Promise<ImportSummary> {
    const body = new FormData();
    body.set('excelfile', file, file.name);
    if (review) body.set('validar', '1');
    return firstValueFrom(this.http.post<ImportSummary>(endpointsOf(def, this.base).importXlsx, body));
  }

  /** Con `ids` descarga solo esos registros, en el orden del listado. */
  exportXlsx(def: ResourceDef, q: ResourceQuery, ids?: readonly number[]) {
    const params = ids ? { orden: toExportParams(q)['orden'], ids: ids.join(',') } : toExportParams(q);
    return this.download(endpointsOf(def, this.base).exportXlsx, [def.titulo, def.views?.find(v => v.module === def.module)?.label.toLowerCase()].filter(Boolean).join(' '), params);
  }
  /** Los registros actuales, con su ID y en el formato de importar. `params` son la búsqueda y los filtros del listado. */
  currentXlsx(def: ResourceDef, params: Record<string, string>) { return this.download(endpointsOf(def, this.base).currentXlsx, `${def.plural} para actualizar`, params); }
  importErrors(def: ResourceDef) { return this.download(endpointsOf(def, this.base).importErrors, `errores ${def.titulo}`); }
  async download(url: string, title: string, params: Record<string, string> = {}): Promise<void> {
    const full = url.startsWith(this.base) ? url : this.base + url;
    const blob = await firstValueFrom(this.http.get(full, { params, responseType: 'blob' }));
    downloadBlob(blob, MIME.xlsx, exportFileName(title, 'xlsx', this.fmt.today()));
  }
}
