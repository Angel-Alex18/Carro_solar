// El puerto local solo usa rutas que la API atiende (evita errores como «api/avance-rutas», que no existía).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { METODOS_PUERTO, PuertoLocal } from '../src/core/puerto-steam.js';

test('cada método del contrato existe en PuertoLocal', () => {
  for (const m of METODOS_PUERTO) assert.equal(typeof PuertoLocal.prototype[m], 'function', m);
});
test('las rutas del puerto local existen en server/api.js', () => {
  const puerto = readFileSync(new URL('../src/core/puerto-steam.js', import.meta.url), 'utf8');
  const api = readFileSync(new URL('../server/api.js', import.meta.url), 'utf8');
  const rutasApi = [...api.matchAll(/'(\/api\/[a-z-]+)'/g)].map((m) => m[1]);
  const usadas = [...puerto.matchAll(/`?'?api\/([a-z-]+)/g)].map((m) => `/api/${m[1]}`);
  assert.ok(usadas.length >= 10);
  for (const r of new Set(usadas)) assert.ok(rutasApi.includes(r), `ruta inexistente en la API: ${r}`);
});
