import { ImportColumn, ResourceDef } from './resource.model';

/** Primera columna de todos los Excel: vacía crea un registro, con ID lo actualiza. También se reconoce «ID marca» en Marcas, salvo que otra columna se llame así. */
export function idColumn(def: ResourceDef): ImportColumn {
  const own = `ID ${def.singular}`;
  return { key: 'id', title: 'ID', type: 'integer', help: 'Vacío: crea un registro. Con ID: actualiza ese registro, y una celda vacía conserva el dato que ya tenía.', example: '', aliases: def.importer?.columns.some(c => c.title === own) ? [] : [own] };
}
