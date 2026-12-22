import { HttpClient, httpResource } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { downloadBlob, exportFileName, MIME } from '@zonacards/ui/core';
import { firstValueFrom } from 'rxjs';
import { PROGRAM } from '../../core/config/program-config';
import { FormatService } from '../../core/format/format.service';
import { ActivitySummary, ChangeEntry, ImportSummary, ListResponse, LookupName, LookupOption, ResourceDef, ResourceQuery, Row } from './resource.model';
import { endpointsOf, toExportParams, toListBody } from './resource.util';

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

  /** Ficha completa, historial y actividad de un registro. Se llaman en un contexto de inyección; sin id no piden nada. */
  record(def: () => ResourceDef, id: () => number | undefined) { return httpResource<Row>(() => { const i = id(); return i === undefined ? undefined : endpointsOf(def(), this.base).detail(i); }); }
  history(def: () => ResourceDef, id: () => number) { return httpResource<ChangeEntry[]>(() => endpointsOf(def(), this.base).history(id())); }
  activity(def: () => ResourceDef, id: () => number) { return httpResource<ActivitySummary>(() => endpointsOf(def(), this.base).activity(id())); }

  get(def: ResourceDef, id: number) { return firstValueFrom(this.http.get<Row>(endpointsOf(def, this.base).detail(id))); }
  save(def: ResourceDef, body: Record<string, unknown>) { return firstValueFrom(this.http.post<{ id: number }>(endpointsOf(def, this.base).save, body)); }
  toggle(def: ResourceDef, id: number, activo: boolean) {
    return firstValueFrom(this.http.post<void>(endpointsOf(def, this.base).toggle, { id, estado: activo ? 1 : 0 }));
  }
  /** Segundo envío, como en el Admin anterior: primero los datos y luego las imágenes con el id. */
  uploadImages(def: ResourceDef, id: number, files: Record<string, File>) {
    const body = new FormData();
    body.set('id', String(id));
    for (const [k, f] of Object.entries(files)) body.set(k, f, f.name);
    return firstValueFrom(this.http.post<void>(endpointsOf(def, this.base).images, body));
  }
  /** Con `review` el servidor revisa el archivo y no guarda nada. */
  async importXlsx(def: ResourceDef, file: File, review: boolean): Promise<ImportSummary> {
    const body = new FormData();
    body.set('excelfile', file, file.name);
    if (review) body.set('validar', '1');
    return firstValueFrom(this.http.post<ImportSummary>(endpointsOf(def, this.base).importXlsx, body));
  }

  exportXlsx(def: ResourceDef, q: ResourceQuery) { return this.download(endpointsOf(def, this.base).exportXlsx, def.titulo, toExportParams(q)); }
  importErrors(def: ResourceDef) { return this.download(endpointsOf(def, this.base).importErrors, `errores ${def.titulo}`); }
  async download(url: string, title: string, params: Record<string, string> = {}): Promise<void> {
    const full = url.startsWith(this.base) ? url : this.base + url;
    const blob = await firstValueFrom(this.http.get(full, { params, responseType: 'blob' }));
    downloadBlob(blob, MIME.xlsx, exportFileName(title, 'xlsx', this.fmt.today()));
  }
}
