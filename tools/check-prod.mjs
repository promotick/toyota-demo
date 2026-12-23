// Falla si la compilación de producción contiene algo de la demo.
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

const root = process.argv[2] ?? 'dist/beneficios-admin/browser';
const FORBIDDEN = /(admin|marketing|consulta|quispe|torres)@example\.com|auth\/demo|demo-codigos|rol de prueba|cuenta de prueba|mockServiceWorker|demo-db-v\d/;
const files = (await readdir(root, { recursive: true, withFileTypes: true })).filter(f => f.isFile()).map(f => join(f.parentPath, f.name));
const bad = [];
for (const f of files) {
  if (/[\\/](demo|programs|ejemplo)[\\/]/.test(f)) bad.push(f);
  else if (/\.(js|json|html)$/.test(f) && FORBIDDEN.test(await readFile(f, 'utf8'))) bad.push(f);
}
if (!files.length || bad.length) { console.error('La compilación de producción contiene archivos de la demo:\n' + bad.join('\n')); process.exit(1); }
console.log(`Producción limpia: ${files.length} archivos sin restos de la demo.`);
