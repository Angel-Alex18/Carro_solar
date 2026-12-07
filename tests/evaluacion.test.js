import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluar, puntajePrediccion, faseConEvidencia } from '../src/core/evaluacion.js';
import { estadoInicial } from '../src/core/estado-carro.js';
import { TelemetriaCarro } from '../src/core/telemetria.js';
import { registrarExperimento, contradice } from '../src/core/experimentos.js';
import { crearEntrada, buscar, hipotesisPrevia } from '../src/core/bitacora.js';
import { readFileSync } from 'node:fs';

test('SUB-21.10: sin evidencia → «Evidencia insuficiente», no desempeño bajo', () => {
  const r = evaluar({ estado: estadoInicial() });
  assert.equal(r.puntajeGlobal, null); for (const d of Object.values(r.dimensiones)) assert.equal(d.puntaje, null);
  assert.equal(r.nivel, 'Evidencia insuficiente');
});

test('SUB-12.10: montar todo con el botón automático no es dominio de ingeniería', () => {
  const e = estadoInicial(); e.montaje.piezas.forEach((p) => { p.estado = 'montada'; p.por = 'automatico'; });
  const r = evaluar({ estado: e }); assert.ok(r.dimensiones.E.puntaje < 50);
  assert.equal(r.dimensiones.E.requisitos.find((q) => q.id === 'montaje-propio').cumple, false);
});

test('SUB-21.03/21.05: experimentos con predicción puntúan y conservan la evidencia', () => {
  const e = estadoInicial();
  e.aprendizaje.experimentos = [registrarExperimento({ tipo: 'velocidad-maxima', configuracion: e.configuracion, prediccion: { velocidadKmh: 75 }, resultado: { velocidadMaxKmh: 76 } })];
  const r = evaluar({ estado: e }); assert.equal(r.dimensiones.M.puntaje, 100); assert.equal(r.dimensiones.M.evidencias.predicciones, 1);
  assert.throws(() => registrarExperimento({ tipo: 'frenada', configuracion: e.configuracion, resultado: {} }), /predicción/);
  assert.equal(puntajePrediccion(50, 100), 10); assert.equal(puntajePrediccion(85, 100), 70);
});

test('SUB-21.08/21.09: Arte lo califica el docente; el Cd·A no puntúa Arte', () => {
  const e = estadoInicial(); e.configuracion.carroceria.concepto = 'bullet';
  e.aprendizaje.bitacora = [{ tipo: 'explicacion', fase: 'A', texto: 'Elegí el perfil bala por…' }];
  const r = evaluar({ estado: e }); assert.equal(r.dimensiones.A.puntaje, null); assert.equal(r.dimensiones.A.estado, 'pendiente_revision');
  assert.equal(evaluar({ estado: e, revisionDocente: { A: 80 } }).dimensiones.A.puntaje, 80);
});

test('SUB-20.10: completar una fase solo cuenta como evidencia con experimento o explicación', () => {
  assert.equal(faseConEvidencia('M', { experimentos: [] }), false);
  assert.equal(faseConEvidencia('M', { experimentos: [{ tipo: 'velocidad-maxima', prediccion: { velocidadKmh: 70 } }] }), true);
});

test('SUB-21.06/21.07/21.10: la rúbrica 2.0 está versionada, con descriptores observables y pesos justificados', () => {
  const r = JSON.parse(readFileSync(new URL('../rubrics.json', import.meta.url), 'utf8'));
  assert.equal(r.version, '2.0.0'); assert.ok(r.justificacion_pesos.length > 50);
  assert.equal(r.criteria.reduce((a, c) => a + c.weight_pct, 0), 100);
  for (const c of r.criteria) { assert.ok(c.evidencia_observable.length > 10, c.area); assert.ok(c.levels['0']); }
});

test('SUB-21.01/21.02/21.04: eventos educativos con id y sesión; física solo agregada; reenviar no duplica', async () => {
  const enviados = [];
  const puerto = { enviarEventos: async (jsonl) => { const evs = jsonl.split('\n').map((l) => JSON.parse(l)); enviados.push(...evs); return { aceptados: evs.map((e) => e.evento_id) }; } };
  const t = new TelemetriaCarro({ puertoImpl: puerto }); t.setContexto({ actividad: 'M' });
  const ev = t.educativo('prediccion', { valor: 70 }); assert.equal(ev.clase, 'educativa'); assert.ok(ev.evento_id && ev.sesion && ev.actividad === 'M');
  t.fisicaMuestra({ speedKmh: 40, distanceM: 10 }); assert.equal(t.cola.length, 1, 'las muestras físicas no van a la cola');
  await t.enviar(); await t.enviar(); assert.equal(enviados.length, 1);
  assert.throws(() => t.educativo('inventado'), RangeError);
  assert.equal(t.resumenFisico().clase, 'fisica');
});

test('SUB-22.01–22.04/22.08: bitácora de decisiones vinculada a la configuración; hipótesis previa; búsqueda por tema', () => {
  const h = crearEntrada({ tipo: 'hipotesis', texto: 'Con relación 6 subirá mejor la cuesta', temas: ['transmision'], revision: 3, configuracion: { transmision: { relacion: 6 } } }, Date.parse('2026-12-01T10:00:00Z')).entrada;
  const d = crearEntrada({ tipo: 'contradiccion', texto: 'La velocidad máxima bajó más de lo esperado', temas: ['transmision', 'energia'] }, Date.parse('2026-12-01T11:00:00Z')).entrada;
  assert.equal(h.revision, 3); assert.equal(h.configuracion.transmision.relacion, 6);
  assert.equal(buscar([h, d], { tema: 'energia' }).length, 1);
  assert.ok(hipotesisPrevia([h], { ts: '2026-12-01T10:30:00Z' })); assert.ok(!hipotesisPrevia([h], { ts: '2026-12-01T09:00:00Z' }));
  assert.equal(crearEntrada({ tipo: 'decision', texto: 'corto' }).ok, false);
  assert.ok(contradice(90, 70)); assert.ok(!contradice(72, 70));
});
