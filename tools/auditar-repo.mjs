// Auditoría del repositorio (SUB-01.01–01.06, 01.10): se ejecuta en CI y antes de publicar.
// Falla si se versionan dependencias o compilados, si la versión de Node declarada no cubre la que piden
// las herramientas, si falta algún modelo del catálogo o si un recurso no tiene procedencia registrada.
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { PIEZAS_DATA } from '../src/core/catalogo-piezas.js';

const raiz = new URL('..', import.meta.url);
const leer = (r) => readFileSync(new URL(r, raiz), 'utf8');
const errores = []; const avisos = [];

// 1) node_modules y dist no se versionan
const ignorado = leer('.gitignore');
for (const d of ['node_modules/', 'dist/', 'data/guardado/']) if (!ignorado.includes(d)) errores.push(`.gitignore no excluye ${d}`);
try {
  const versionados = execSync('git ls-files', { cwd: new URL('.', raiz), stdio: ['ignore', 'pipe', 'ignore'] }).toString().split('\n');
  for (const f of versionados) if (/^(node_modules|dist)\//.test(f)) { errores.push(`Archivo versionado que no debería: ${f}`); break; }
} catch { avisos.push('Sin repositorio Git: no se pudo revisar qué archivos están versionados.'); }

// 2) Node declarado vs. requisitos reales de Vite
const pkg = JSON.parse(leer('package.json'));
const lock = JSON.parse(leer('package-lock.json'));
const viteEngines = lock.packages['node_modules/vite']?.engines?.node;
if (!pkg.engines?.node) errores.push('package.json no declara engines.node');
else if (viteEngines && pkg.engines.node.replace(/\s/g, '') !== viteEngines.replace(/\s/g, '')) errores.push(`engines.node («${pkg.engines.node}») no coincide con lo que exige Vite («${viteEngines}»)`);
const nvm = existsSync(new URL('.nvmrc', raiz)) ? leer('.nvmrc').trim() : null;
if (!nvm) errores.push('Falta .nvmrc');
const [mayor, menor] = process.versions.node.split('.').map(Number);
if (!((mayor === 20 && menor >= 19) || (mayor === 22 && menor >= 12) || mayor > 22)) avisos.push(`Este Node (${process.versions.node}) no cumple ${pkg.engines?.node}: Vite no arrancará.`);

// 3) lock con binarios para los tres sistemas (instalación reproducible fuera de Windows)
for (const so of ['linux-x64-gnu', 'win32-x64-msvc', 'darwin-arm64']) if (!Object.keys(lock.packages).some((k) => k.includes(`lightningcss-${so}`))) errores.push(`package-lock.json sin binario lightningcss-${so}`);

// 4) modelos del catálogo presentes y con procedencia registrada
const modelos = new Set(readdirSync(new URL('public/modelos/', raiz)).filter((f) => f.endsWith('.glb')));
const creditos = existsSync(new URL('docs/CREDITOS_Y_LICENCIAS.md', raiz)) ? leer('docs/CREDITOS_Y_LICENCIAS.md') : '';
for (const p of PIEZAS_DATA) for (const a of p.archivos ?? []) {
  const f = a.file ?? a;
  if (!modelos.has(f)) errores.push(`Falta el modelo ${f} (pieza ${p.id})`);
  if (!creditos.includes(f)) errores.push(`Sin procedencia registrada: ${f}`);
}

for (const a of avisos) console.warn(`AVISO  ${a}`);
for (const e of errores) console.error(`ERROR  ${e}`);
console.log(errores.length ? `Auditoría: ${errores.length} error(es).` : `Auditoría correcta (${modelos.size} modelos, Node ${pkg.engines.node}).`);
process.exit(errores.length ? 1 : 0);
