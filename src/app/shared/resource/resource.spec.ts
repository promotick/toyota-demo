import { MODULES } from '../../core/access/modules';
import { describe, expect, it } from 'vitest';
import { moduleForUrl } from '../../core/access/modules';
import { safeReturnUrl } from '../../core/auth/guards';
import { ProgramConfig, programConfigErrors } from '../../core/config/program-config';
import { RESOURCES } from '../../features/registry';
import { ALERTS, change, rate } from '../../features/dashboard/dashboard.model';
import { BENEFICIOS } from '../../features/beneficios/beneficios.def';
import { bodyProblems, buildForm, fieldProblem, isWebUrl, summaryLine } from './form-builder';
import { FieldDef } from './resource.model';
import { applyProgram, formFields, monthsAgo, parseQuery, parseRange, previousQuery, sortChoices, toExportParams, toQueryParams, variation } from './resource.util';
import { parseSheets, pushSheet, sheetsText } from './sheet-links';
import toyota from '../../../../public/config/program.json';
import ejemplo from '../../../../public/config/programs/ejemplo.json';

const TODAY = '2026-12-21';
const canjes = RESOURCES.find(d => d.module === 'reporte-canjes')!;

describe('definiciones de recursos', () => {
  for (const d of RESOURCES.filter(x => x.columns.length)) {
    it(`${d.module}: tarjeta, orden y filtros apuntan a columnas que existen`, () => {
      const cols = d.columns.map(c => c.id);
      expect(new Set(cols).size).toBe(cols.length);
      const { heading, initials, title, titleExtra, subtitle, image, thumb, meta, fields, footer } = d.card;
      expect(cols).toEqual(expect.arrayContaining([heading, typeof initials === 'string' ? initials : undefined, title, titleExtra, subtitle, image, thumb, meta, footer?.field, footer?.extra, ...fields].filter(Boolean)));
      // Estructura de la tarjeta: sin ID y sin un dato suelto.
      expect(fields).not.toContain('id'); /* Un rango ocupa las dos columnas. */ const dates = fields.filter(x => { const c = d.columns.find(y => y.id === x); return c?.type === 'date' && d.columns.find(y => y.id === c.cell?.join?.[0])?.type === 'date'; }).length; expect((fields.length + dates) % 2).toBe(0);
      expect(d.columns.find(c => c.id === d.sort.id) ?? { sortable: true }).toBeTruthy();
      const ids = formFields(d).map(f => f.id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const r of d.form?.rules ?? []) expect(ids).toContain(r.field);
    });
  }
});

describe('relaciones y celdas', () => {
  const by = (m: string) => RESOURCES.find(x => x.module === m)!;
  for (const d of RESOURCES.filter(x => x.columns.length)) it(`${d.module}: apuntan a módulos, filtros y columnas que existen`, () => {
    const cols = d.columns.map(c => c.id);
    for (const c of d.columns) {
      if (c.ref?.module) expect(by(c.ref.module), c.id).toBeTruthy();
      if (c.count) expect(by(c.count.module).filters?.map(f => f.id), c.id).toContain(c.count.filter);
      if (c.cell) expect(cols).toEqual(expect.arrayContaining([c.cell.image, ...(c.cell.join ?? []), ...(c.cell.below ?? [])].filter(Boolean)));
    }
    for (const r of d.related ?? []) {
      const t = by(r.module); expect(t.filters?.map(f => f.id)).toContain(r.filter); if (r.months) expect(t.filters?.map(f => f.id)).toContain('periodo');
      expect(t.columns.map(c => c.id)).toEqual(expect.arrayContaining([r.show?.title, r.show?.detail, r.show?.date].filter(Boolean)));
    }
  });
  it('al apagar un módulo desaparecen sus enlaces, sus cantidades y su grupo', () => {
    const off = applyProgram(by('marcas'), { ...(toyota as unknown as ProgramConfig), modulos: { desactivados: ['locales'] } } as unknown as ProgramConfig);
    expect(off.columns.some(c => c.id === 'locales')).toBe(false); expect(off.related!.some(r => r.module === 'locales')).toBe(false);
  });
});

describe('fichas apiladas', () => {
  it('van y vuelven en la URL, y volver a un registro abierto no apila otra', () => {
    const refs = parseSheets('2~usuarios.4', 'roles'); expect(refs).toEqual([{ module: 'roles', id: 2 }, { module: 'usuarios', id: 4 }]);
    expect(sheetsText(refs, 'roles')).toBe('2~usuarios.4'); expect(sheetsText([], 'roles')).toBeNull();
    expect(pushSheet(refs, { module: 'roles', id: 2 })).toEqual([refs[0]]); expect(pushSheet(refs, { module: 'roles', id: 3 })).toHaveLength(3);
    for (const v of ['', 'x', '2~', '../a.1', '1 or 1']) expect(parseSheets(v, 'roles')).toEqual([]);
  });
});

describe('consulta en la URL', () => {
  const get = (o: Record<string, string>) => (k: string) => o[k] ?? null;
  it('ignora valores inválidos', () => {
    const q = parseQuery(BENEFICIOS, get({ pagina: '-3', filas: '9999', orden: 'clave', 'f.marcaId': '1 or 1=1' }), TODAY);
    expect(q).toMatchObject({ page: 1, size: 25, sort: 'id', desc: true, filters: {} });
  });
  it('los valores por defecto no ensucian la URL y lo demás va y vuelve', () => {
    const q = parseQuery(canjes, get({}), TODAY);
    expect(Object.values(toQueryParams(canjes, q, TODAY)).every(v => v === null)).toBe(true);
    const other = parseQuery(BENEFICIOS, get({ q: 'spa', 'f.marcaId': '5', pagina: '2', orden: 'titulo' }), TODAY);
    const url = toQueryParams(BENEFICIOS, other, TODAY);
    expect(parseQuery(BENEFICIOS, k => url[k] ?? null, TODAY)).toEqual(other);
  });
  it('la descarga lleva los mismos filtros', () => {
    expect(toExportParams({ q: 'a', filters: { marcaId: '5' }, sort: 'id', desc: true, page: 4, size: 10 })).toEqual({ orden: '-id', busqueda: 'a', 'f.marcaId': '5' });
  });
  it('fechas: fin de mes y rangos invertidos', () => {
    expect(monthsAgo('2026-05-31', 3)).toBe('2026-02-28');
    expect(monthsAgo('2026-01-15', 1)).toBe('2025-12-15');
    expect(parseRange('2026-02-01~2026-01-01')).toBeNull();
    expect(parseRange('2026-02-30~2026-03-01')).toBeNull();
  });
});

describe('comparar con el periodo anterior', () => {
  const def = RESOURCES.find(r => r.module === 'reporte-canjes')!;
  it('usa los mismos días justo antes y conserva los demás filtros', () => {
    const q = parseQuery(def, k => (({ 'f.periodo': '2026-12-01~2026-12-10', q: 'latte' }) as Record<string, string>)[k] ?? null, '2026-12-22');
    const p = previousQuery(def, q)!;
    expect([p.from, p.to]).toEqual(['2026-11-21', '2026-11-30']);
    expect(p.query).toMatchObject({ q: 'latte', page: 1, size: 1, filters: { periodo: '2026-11-21~2026-11-30' } });
    expect(q.filters['periodo']).toBe('2026-12-01~2026-12-10');
  });
  it('sin periodo no compara y sin base no inventa un porcentaje', () => {
    expect(previousQuery(BENEFICIOS, parseQuery(BENEFICIOS, () => null, '2026-12-22'))).toBeNull();
    expect([variation(150, 100), variation(50, 100), variation(5, 0)]).toEqual([50, -50, null]);
  });
});

describe('mensajes de error', () => {
  it('dicen qué hacer según el campo, y el resumen lo nombra sin repetir', () => {
    const f = (type: FieldDef['type'], label: string) => ({ id: 'x', label, type, required: true }) as FieldDef;
    const line = (d: FieldDef, v: unknown) => summaryLine(d, fieldProblem(d, v)!);
    expect(fieldProblem(f('select', 'Marca'), null)).toBe('Elige una opción.');
    expect([line(f('text', 'Título'), ''), line(f('select', 'Marca'), null), line(f('image', 'Logo'), null), line(f('url', 'Enlace'), 'hola')])
      .toEqual(['Completa «Título»', 'Elige «Marca»', 'Sube «Logo»', 'Enlace: Ingresa una dirección que empiece con https:// o http://.']);
  });
});

describe('orden', () => {
  it('el inicial de cada listado tiene nombre y ninguno habla del ID', () => {
    for (const d of RESOURCES.filter(r => r.columns.length)) {
      const all = sortChoices(d); expect(all.map(o => o.id), d.module).toContain((d.sort.desc ? '-' : '') + d.sort.id);
      expect(all.some(o => /^ID\b[^:]*: (mayor|menor)/.test(o.label) && o.id.replace('-', '') === 'id')).toBe(false); expect(new Set(all.map(o => o.id)).size).toBe(all.length);
    }
  });
});

describe('acciones de la búsqueda global', () => {
  it('usan el mismo texto que el botón del listado', () => {
    for (const m of MODULES) expect(m.alta, m.id).toBe(RESOURCES.find(r => r.module === m.id)?.nuevo);
  });
});

describe('vistas de un mismo listado', () => {
  it('comparten filtros y título, y cada módulo existe', () => {
    for (const d of RESOURCES.filter(r => r.views)) for (const v of d.views!) {
      const o = RESOURCES.find(r => r.module === v.module)!; expect(o.titulo).toBe(d.titulo); for (const f of o.filters!) { const same = d.filters!.find(x => x.id === f.id); if (same) expect(same).toEqual(f); } expect(o.views).toBe(d.views);
    }
  });
});

describe('totales de los reportes', () => {
  it('todos los reportes tienen, usan columnas que existen y siguen a la configuración', () => {
    for (const d of RESOURCES.filter(r => r.module.startsWith('reporte-'))) {
      expect(d.totals?.length).toBeGreaterThan(1);
      for (const t of d.totals!) expect(t.op === 'count' || !!t.field, d.module).toBe(true);
      expect(new Set(d.columns.map(c => c.id)).size).toBe(d.columns.length); expect(d.columns.every(Boolean)).toBe(true);
    }
    const off = applyProgram(canjes, { ...(toyota as unknown as ProgramConfig), recursos: { 'reporte-canjes': { ocultar: ['montoCupon'], etiquetas: { 'total.registros': 'Compras' } } } } as unknown as ProgramConfig);
    expect(off.totals!.map(t => t.label)).toEqual(['Compras', 'Participantes que canjearon']);
  });
});

describe('dashboard', () => {
  it('los avisos usan filtros que el listado reconoce', () => {
    for (const a of Object.values(ALERTS)) {
      const def = RESOURCES.find(r => r.module === a.module)!;
      expect(toQueryParams(def, parseQuery(def, k => a.query[k] ?? null, '2026-12-22'), '2026-12-22')).toMatchObject(a.query);
    }
  });
  it('variación y tasa del embudo', () => {
    expect([change(110, 100), change(1, 3), change(5, 0), rate(1, 0)]).toEqual([10, -66.7, null, 0]);
  });
});

describe('seguridad de enlaces', () => {
  it('solo vuelve a rutas internas', () => {
    for (const v of ['//otro.com', '/\\otro.com', 'https://otro.com', 'javascript:alert(1)', '/ingresar', '/\n/otro.com', null]) expect(safeReturnUrl(v)).toBe('/');
    expect(safeReturnUrl('/beneficios/lista?q=spa')).toBe('/beneficios/lista?q=spa');
  });
  it('solo acepta http y https', () => {
    for (const v of ['javascript:alert(1)', 'data:text/html,x', 'example.com', '']) expect(isWebUrl(v)).toBe(false);
    expect(isWebUrl('https://example.com/a')).toBe(true);
  });
  it('una URL toma el módulo más específico', () => {
    expect(moduleForUrl('/beneficios/marcas/3?q=1')?.id).toBe('marcas');
    expect(moduleForUrl('/beneficios/lista')?.id).toBe('beneficios');
    expect(moduleForUrl('/beneficiosx')).toBeFalsy();
  });
});

describe('formularios', () => {
  it('un campo oculto por condición no se exige', () => {
    const body = { ilimitado: true, tipoBeneficio: 'regalo', canjeable: false };
    const p = bodyProblems(BENEFICIOS, body);
    expect(p['stock']).toBeUndefined(); expect(p['valorBeneficio']).toBeUndefined(); expect(p['tipoCanje']).toBeUndefined();
    expect(p['titulo']).toBe('Completa este campo.');
    expect(bodyProblems(BENEFICIOS, { ...body, ilimitado: false })['stock']).toBeTruthy();
  });
  it('la campaña no termina antes de empezar', () => {
    expect(bodyProblems(BENEFICIOS, { inicioCampania: '2026-05-02', finCampania: '2026-05-01' })['finCampania']).toBeTruthy();
    const f = buildForm(BENEFICIOS, null);
    f.patchValue({ inicioCampania: '2026-05-02', finCampania: '2026-05-01' });
    f.controls['finCampania'].updateValueAndValidity();
    expect(f.controls['finCampania'].invalid).toBe(true);
  });
});

describe('configuración del programa', () => {
  it('las configuraciones incluidas son válidas', () => {
    expect(programConfigErrors(toyota)).toEqual([]);
    expect(programConfigErrors(ejemplo)).toEqual([]);
    expect(programConfigErrors({ ...ejemplo, reglas: { vinObligatorio: true } })).toEqual(['reglas.vinObligatorio: no puede ser true con el módulo vin desactivado']);
    const load = (p: unknown) => applyProgram(RESOURCES.find(d => d.module === 'participantes-carga')!, p as ProgramConfig).importer!.columns.find(c => c.key === 'vin');
    expect(load(toyota)?.required).toBe(true); expect(load({ ...toyota, reglas: { vinObligatorio: false } })?.required).toBe(false); expect(load(ejemplo)).toBeUndefined();
  });
  it('explica qué falta', () => expect(programConfigErrors({}).length).toBeGreaterThan(0));
  it('al apagar un módulo desaparecen sus columnas y campos en los demás', () => {
    const p = { ...(toyota as unknown as ProgramConfig), modulos: { desactivados: ['vin'] }, recursos: { participantes: { titulo: 'Socios', singular: 'socio', etiquetas: { email: 'Correo' } } } } as unknown as ProgramConfig;
    const d = applyProgram(RESOURCES.find(x => x.module === 'participantes')!, p);
    expect(d.titulo).toBe('Socios');
    expect(d.columns.some(c => c.id === 'vin')).toBe(false);
    expect(d.card.fields).not.toContain('vin');
    expect(d.columns.find(c => c.id === 'email')?.header).toBe('Correo');
  });
});
