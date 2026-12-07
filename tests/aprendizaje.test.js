// Lecciones aprendidas (SUB-22.05, 22.06, 22.08, 22.10) y entrega (SUB-10.03, 10.04, 10.06).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearLeccion, corregirLeccion, versionActual, buscarLecciones, validarLeccion } from '../src/core/lecciones.js';
import { prepararEntrega, resultadosDisponibles, puedeEntregar, nuevaClave } from '../src/core/entrega.js';

const datos = { problema: 'La batería se agotó antes de la meta', decision: 'Bajé la relación a 3.6:1', conclusion: 'Menos par pero menor consumo en llano', aplicabilidad: 'Solo en recorridos sin pendiente', evidencia: ['bit-1'], etiquetas: 'Energia, transmision' };

test('SUB-22.06: una lección exige condiciones de aplicación y evidencia', () => {
  assert.ok(validarLeccion({ ...datos, aplicabilidad: '' }).length > 0);
  assert.ok(validarLeccion({ ...datos, evidencia: [] }).length > 0);
  assert.equal(validarLeccion(datos).length, 0);
});
test('SUB-22.10: corregir agrega versión y conserva la anterior', () => {
  const { leccion } = crearLeccion(datos, { ahora: 1000, revision: 3 });
  const r = corregirLeccion(leccion, { ...datos, conclusion: 'En llano conviene 3.6:1; en pendiente no alcanza' }, { ahora: 2000, revision: 5 });
  assert.equal(r.leccion.versiones.length, 2);
  assert.equal(r.leccion.versiones[0].conclusion, datos.conclusion);
  assert.equal(versionActual(r.leccion).revision_diseno, 5);
});
test('SUB-22.08: búsqueda por etiqueta y por texto', () => {
  const { leccion } = crearLeccion(datos, { ahora: 1 });
  assert.equal(buscarLecciones([leccion], '', 'energia').length, 1);
  assert.equal(buscarLecciones([leccion], '', 'aerodinamica').length, 0);
  assert.equal(buscarLecciones([leccion], 'pendiente').length, 1);
});
test('SUB-10.04: la entrega lleva la configuración de cada experimento y la versión', () => {
  const disp = resultadosDisponibles({ experimentos: [{ id: 'x1', tipo: 'transmision', ts: '2026-12-01', resumen: 'ok', configuracion: { transmision: { relacion: 4.2 } } }] });
  const r = prepararEntrega({ clave: nuevaClave(), revision: 7, seleccion: ['x1'], disponibles: disp, respuestas: { decision: 'La relación de transmisión, por el par en pendiente.', prediccion: 'Predije 60 km/h y medí 52 km/h por el viento.' } });
  assert.ok(r.ok, r.errores.join());
  assert.equal(r.cuerpo.revision, 7);
  assert.equal(r.cuerpo.resultados[0].configuracion?.transmision?.relacion ?? r.cuerpo.resultados[0].detalle?.configuracion?.transmision?.relacion, 4.2);
});
test('SUB-10.06: política de nuevas entregas', () => {
  assert.equal(puedeEntregar([]), true);
  assert.equal(puedeEntregar([{ estado: 'entregado' }]), false);
  assert.equal(puedeEntregar([{ estado: 'devuelto' }]), true);
});
