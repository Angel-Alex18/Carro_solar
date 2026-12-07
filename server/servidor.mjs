// Servidor de DEMOSTRACIÓN del carro solar: API con identidad (server/api.js) + archivos estáticos.
//  - Con `npm run dev` (Vite) solo se usa la API: vite.config.js reenvía /api a este servidor.
//  - Con `npm run demo` sirve también la aplicación SIN compilar (mapa de importación hacia node_modules) o, si existe, dist/.
// En STEAM no se ejecuta: el cliente usa src/core/puerto-steam.js con la implementación de la plataforma.
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { join, normalize, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crearApi } from './api.js';

const RAIZ = fileURLToPath(new URL('..', import.meta.url)).replace(/[\\/]+$/, ''); // sin separador final: si no, la comprobación de ruta rechaza todo
const PUERTO = Number(process.env.PORT) || 3300;
const MODO = process.env.CARRO_MODO ?? 'fuentes'; // 'fuentes' | 'dist' | 'api'
const api = crearApi({ raiz: RAIZ, usuarioDemo: process.env.CARRO_USUARIO_DEMO ?? 'alumno-demo' });
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.glb': 'model/gltf-binary', '.png': 'image/png', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.map': 'application/json' };
const MAPA_IMPORTACION = { imports: {
  '@babylonjs/core': '/node_modules/@babylonjs/core/index.js', '@babylonjs/core/': '/node_modules/@babylonjs/core/',
  '@babylonjs/loaders': '/node_modules/@babylonjs/loaders/index.js', '@babylonjs/loaders/glTF': '/node_modules/@babylonjs/loaders/glTF/index.js', '@babylonjs/loaders/': '/node_modules/@babylonjs/loaders/'
} };
const PROHIBIDO = [/^data\/(guardado|avance|entregas|revisiones|telemetry|db)\//, /^server\//, /^\.git/];

function enviar(res, codigo, cuerpo, cabeceras = {}) { res.writeHead(codigo, { 'X-Content-Type-Options': 'nosniff', ...cabeceras }); res.end(cuerpo); }
async function leerCuerpo(req, max = 1024 * 1024) { const c = []; let n = 0; for await (const x of req) { n += x.length; if (n > max) throw new Error('Cuerpo demasiado grande'); c.push(x); } return Buffer.concat(c).toString('utf8'); }

async function estatico(req, res, url) {
  let ruta = decodeURIComponent(url.pathname);
  if (ruta === '/') ruta = '/index.html';
  const rel = normalize(ruta).replace(/^[\\/]+/, '').replaceAll('\\', '/');
  if (rel.includes('..') || PROHIBIDO.some((re) => re.test(rel))) return enviar(res, 403, 'Prohibido');
  const bases = MODO === 'dist' ? [join(RAIZ, 'dist')] : [RAIZ, join(RAIZ, 'public')];
  for (const base of bases) {
    const archivo = join(base, rel);
    if (!archivo.startsWith(base + sep) && archivo !== base) continue;
    try { if (!(await stat(archivo)).isFile()) continue; } catch { continue; }
    let datos = await readFile(archivo);
    let tipo = MIME[extname(archivo)] ?? 'application/octet-stream';
    // JSON importado como módulo (import x from "./lecciones.json") en modo fuentes: se sirve como módulo ES.
    if (MODO !== 'dist' && extname(archivo) === '.json' && req.headers['sec-fetch-dest'] === 'script') { datos = Buffer.from(`export default ${datos.toString('utf8').replace(/^﻿/, '')};`); tipo = MIME['.js']; }
    if (MODO !== 'dist' && rel === 'index.html') datos = Buffer.from(datos.toString('utf8').replace('<head>', `<head>\n  <script type="importmap">${JSON.stringify(MAPA_IMPORTACION)}</script>`));
    return enviar(res, 200, datos, { 'Content-Type': tipo, 'Cache-Control': 'no-cache' });
  }
  return enviar(res, 404, 'No encontrado');
}

export function crearServidor() {
  return http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      if (await api.atender(req, res, url, () => leerCuerpo(req), (c, o, h = {}) => enviar(res, c, JSON.stringify(o), { 'Content-Type': MIME['.json'], 'Cache-Control': 'no-store', ...h }))) return;
      if (MODO === 'api') return enviar(res, 404, 'Solo API');
      if (req.method !== 'GET' && req.method !== 'HEAD') return enviar(res, 405, 'Método no permitido');
      await estatico(req, res, url);
    } catch (e) { console.error(e); if (!res.headersSent) enviar(res, 500, 'Error interno'); }
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  crearServidor().listen(PUERTO, () => console.log(`Carro solar (demostración, modo ${MODO}) en http://localhost:${PUERTO}  ·  cuentas: /sesion.html`));
}
