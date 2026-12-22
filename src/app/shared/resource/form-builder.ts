import { AbstractControl, FormControl, FormGroup, ValidationErrors, ValidatorFn } from '@angular/forms';
import { contrastRatio, isHex, isIsoDate, zcValidators } from '@zonacards/ui/core';
import { latLngOk, phoneOk, scheduleProblem } from './field-values';
import { FieldDef, ResourceDef, Row } from './resource.model';
import { formFields, isEmpty, isFile } from './resource.util';
import { Photo, htmlLength, htmlText } from './rich-text';

/** El texto viaja en el error y zc-field lo muestra tal cual (clave «server» del sistema de diseño). */
const fail = (message: string): ValidationErrors => ({ server: message });

/** Qué hacer con un dato obligatorio vacío: la instrucción cambia según el control. */
const MISSING: Partial<Record<FieldDef['type'], string>> = {
  select: 'Elige una opción.', multiselect: 'Elige al menos una opción.', date: 'Elige una fecha.', datetime: 'Elige la fecha y la hora.', image: 'Sube una imagen.',
  integer: 'Ingresa un número.', decimal: 'Ingresa un número.', percent: 'Ingresa un porcentaje.', money: 'Ingresa un monto.', email: 'Ingresa un correo.', url: 'Ingresa una dirección web.',
  phone: 'Ingresa un teléfono.', ubigeo: 'Elige el departamento, la provincia y el distrito.', location: 'Marca el punto en el mapa.', schedule: 'Marca al menos un día.', list: 'Agrega al menos uno.', steps: 'Agrega al menos un paso.', gallery: 'Agrega al menos una foto.',
};
const missing = (f: FieldDef) => MISSING[f.type] ?? 'Completa este campo.';
/** Línea del resumen de errores. Lo que falta se dice en una acción con su nombre; el resto, nombre y motivo. */
export function summaryLine(f: FieldDef, problem: string): string {
  if (problem !== missing(f)) return `${f.label}: ${problem}`;
  return `${f.type === 'image' ? 'Sube' : ['select', 'multiselect', 'date', 'datetime'].includes(f.type) ? 'Elige' : 'Completa'} «${f.label}»`;
}

/** `now` es "aaaa-mm-ddThh:mm" en la zona del programa y `saved`, el valor que el registro ya tenía. Sin esto no se revisa si una fecha pasó. */
export interface When { now: string; saved?: unknown }
export const PAST_DATE = 'Elige hoy o una fecha futura.';
const isPast = (f: FieldDef, v: string, w: When) => isIsoDate(v.slice(0, 10)) && v !== w.saved && (f.type === 'date' ? v < w.now.slice(0, 10) : v <= w.now);

/** Reglas de un campo como función pura: las usan el formulario y la API simulada. */
export function fieldProblem(f: FieldDef, v: unknown, when?: When): string | null {
  if (f.type === 'permissions') return f.required && !Object.values((v ?? {}) as Record<string, unknown[]>).some(a => a.length) ? 'Concede al menos un permiso.' : null;
  if (isEmpty(v) || (typeof v === 'string' && !v.trim())) return f.required && f.type !== 'switch' ? missing(f) : null;
  if (f.future && when && isPast(f, String(v), when)) return f.type === 'date' ? PAST_DATE : 'Elige una fecha y hora futuras.';
  if (f.type === 'richtext') return !htmlText(v) ? (f.required ? missing(f) : null) : f.maxLength && htmlLength(v) > f.maxLength ? `Usa como máximo ${f.maxLength} caracteres.` : null;
  if (f.type === 'steps') return stepsProblem(f, v);
  if (f.type === 'gallery') return galleryProblem(f, v as Photo[]);
  if (f.maxLength && String(v).length > f.maxLength) return `Usa como máximo ${f.maxLength} caracteres.`;
  if (f.type === 'color') return !isHex(String(v)) ? 'Escribe un color, ej. #EB0A1E.' : contrastRatio(String(v), '#FFFFFF') < 4.5 ? 'Elige un color más oscuro: el texto blanco no se leería bien encima.' : null;
  if (f.type === 'phone') return phoneOk(v) ? null : 'Revisa la cantidad de dígitos del teléfono.';
  if (f.type === 'ubigeo') return /^\d{6}$/.test(String(v)) ? null : missing(f);
  if (f.type === 'location') return latLngOk(v) ? null : missing(f);
  if (f.type === 'schedule') return scheduleProblem(v);
  if (f.type === 'list') return listProblem(f, v as Record<string, unknown>[]);
  if (f.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v))) return 'Ingresa un correo válido, ej. ana@empresa.com.';
  if (f.type === 'url' && !isWebUrl(v)) return 'Ingresa una dirección que empiece con https:// o http://.';
  if (['integer', 'decimal', 'money', 'percent'].includes(f.type)) {
    const n = Number(v);
    if (!Number.isFinite(n)) return 'Ingresa un número.';
    if (f.type === 'integer' && !Number.isInteger(n)) return 'Ingresa un número entero.';
    if (f.min !== undefined && n < f.min) return `El valor mínimo es ${f.min}.`;
    if (f.max !== undefined && n > f.max) return `El valor máximo es ${f.max}.`;
  }
  if (f.pattern && !f.pattern.regex.test(String(v))) return f.pattern.message;
  return null;
}

function stepsProblem(f: FieldDef, v: unknown): string | null {
  if (!Array.isArray(v) || v.some(x => typeof x !== 'string')) return 'Escribe un paso por línea.';
  if (v.length > (f.max ?? 10)) return `Usa como máximo ${f.max ?? 10} pasos.`;
  const long = v.findIndex(x => f.maxLength && x.length > f.maxLength); return long < 0 ? null : `Paso ${long + 1}: usa como máximo ${f.maxLength} caracteres.`;
}
/** La descripción la lee quien no puede ver la foto. */
function galleryProblem(f: FieldDef, list: readonly Photo[]): string | null {
  if (list.length > (f.max ?? 8)) return `Sube como máximo ${f.max ?? 8} fotos.`;
  const none = list.findIndex(p => !p.alt.trim()); return none < 0 ? null : `Describe qué se ve en la foto ${none + 1}.`;
}

/** El primer dato por corregir, con el registro al que pertenece: «Contacto 2, Correo: …». */
function listProblem(f: FieldDef, list: readonly Record<string, unknown>[]): string | null {
  if (list.length > (f.max ?? 20)) return `Agrega como máximo ${f.max ?? 20}.`;
  for (const [i, x] of list.entries()) for (const c of f.fields ?? []) { const p = fieldProblem(c, x[c.id]); if (p) return `${f.itemLabel} ${i + 1}, ${c.label.toLowerCase()}: ${p}`; }
  return null;
}

/** Solo http y https: nunca javascript: ni data: en un enlace que luego se abre. */
export function isWebUrl(v: unknown): boolean {
  try { return ['http:', 'https:'].includes(new URL(String(v)).protocol) && /^https?:\/\//i.test(String(v)); } catch { return false; }
}

/** El campo con su obligatoriedad resuelta para esos valores. */
export const resolved = (f: FieldDef, v: Record<string, unknown>): FieldDef => (f.requiredIf ? { ...f, required: f.requiredIf(v) } : f);
const validatorOf = (f: FieldDef, when?: () => When): ValidatorFn => (c: AbstractControl) => { const p = fieldProblem(resolved(f, (c.parent as ResourceForm | null)?.getRawValue() ?? {}), c.value, when?.()); return p ? fail(p) : null; };

export function initialValue(f: FieldDef): unknown {
  if (f.initial !== undefined) return f.initial;
  if (f.type === 'switch') return false;
  if (['multiselect', 'schedule', 'list', 'steps', 'gallery'].includes(f.type)) return [];
  if (f.type === 'permissions') return {};
  return ['text', 'textarea', 'richtext', 'email', 'url', 'phone'].includes(f.type) ? '' : null;
}

export type ResourceForm = FormGroup<Record<string, FormControl<unknown>>>;

/** Los controles de un registro de una lista. */
export const fieldGroup = (fields: readonly FieldDef[], x: Record<string, unknown>): ResourceForm =>
  new FormGroup(Object.fromEntries(fields.map(f => [f.id, new FormControl<unknown>(x[f.id] ?? initialValue(f), { nonNullable: true, validators: [validatorOf(f)] })])));

/** `editing`: la fila es la que se edita; si no, es de donde se copia y nada queda bloqueado. */
export function buildForm(def: ResourceDef, row: Row | null, editing = !!row, now?: () => string): ResourceForm {
  const controls: Record<string, FormControl<unknown>> = {};
  for (const f of formFields(def)) {
    const validators = [validatorOf(f, now && (() => ({ now: now(), saved: editing ? row?.[f.id] : undefined })))];
    if (f.type === 'date') validators.push(zcValidators.date());
    controls[f.id] = new FormControl<unknown>({ value: row?.[f.id] ?? initialValue(f), disabled: !!(editing && f.lockedOnEdit) }, { nonNullable: true, validators });
  }
  const form: ResourceForm = new FormGroup(controls);
  // Las reglas entre campos ponen el error en el campo que la persona debe corregir.
  for (const r of def.form?.rules ?? []) {
    form.controls[r.field]?.addValidators((c: AbstractControl) => {
      const parent = c.parent as ResourceForm | null;
      return !parent || isEmpty(c.value) || r.valid({ ...parent.getRawValue(), [r.field]: c.value }) ? null : fail(r.message);
    });
  }
  return form;
}

/** Problemas de un cuerpo completo (servidor simulado): por campo visible y luego las reglas entre campos. */
export function bodyProblems(def: ResourceDef, body: Record<string, unknown>, now?: string, saved?: Record<string, unknown>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const f of formFields(def)) {
    if (isFile(f) || (f.showIf && !f.showIf(body))) continue;
    const p = fieldProblem(resolved(f, body), body[f.id], now ? { now, saved: saved?.[f.id] } : undefined);
    if (p) out[f.id] = p;
  }
  for (const r of def.form?.rules ?? []) if (!out[r.field] && !isEmpty(body[r.field]) && !r.valid(body)) out[r.field] = r.message;
  return out;
}

