// SUB-23.05: ambos idiomas cubren los mismos mensajes, y toda clave usada por la interfaz nueva existe.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import es from '../i18n/es.js';
import en from '../i18n/en.js';

const claves = (o, p = '') => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? claves(v, `${p}${k}.`) : [`${p}${k}`]));
const valor = (o, k) => k.split('.').reduce((a, p) => a?.[p], o);

test('es y en tienen exactamente las mismas claves', () => {
  assert.deepEqual(claves(en).sort(), claves(es).sort());
});
test('ningún texto vacío en ninguno de los idiomas', () => {
  for (const [nombre, d] of [['es', es], ['en', en]]) for (const k of claves(d)) assert.ok(String(valor(d, k)).trim(), `${nombre}:${k}`);
});
test('las claves usadas por src/ui existen en ambos idiomas', () => {
  const usadas = new Set();
  for (const f of readdirSync(new URL('../src/ui/', import.meta.url))) if (f.endsWith('.js'))
    for (const m of readFileSync(new URL(`../src/ui/${f}`, import.meta.url), 'utf8').matchAll(/\bt\('([a-z_.]+)'/g)) usadas.add(m[1]);
  assert.ok(usadas.size > 40);
  for (const k of usadas) { assert.ok(valor(es, k), `es:${k}`); assert.ok(valor(en, k), `en:${k}`); }
});
