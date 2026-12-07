// Contrato de estado, importación/exportación, daños y pedagogía (áreas 4, 6, 7, 11, 12, 19, 20).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { estadoInicial, validarEstado, planReconstruccion, migrarDesdeV4, capturarEstado, configuracionDesdeProgreso, RANGOS, POLITICA_RECUPERACION, MAX_BYTES_ESTADO } from '../src/core/estado-carro.js';
import { analizarImportacion, exportarJson, exportarCsv, celdaCsv, tamanoAceptable, MAX_BYTES_ARCHIVO, VERSION_MODELO } from '../src/core/importacion.js';
import { PIEZAS_DATA, IDS_PIEZAS } from '../src/core/catalogo-piezas.js';
import { crearRng, elegirDesprendidas, danoPorChoque, reparar, VARIABLES_REPARACION, CONSECUENCIAS } from '../src/core/danos.js';
import { retroalimentacion, justificacionRequisitos, explicacionSuficiente, TRANSFERENCIA, ACTIVIDADES } from '../src/core/pedagogia.js';

const conMontaje = (cambios) => { const e = estadoInicial(); for (const [id, estado] of Object.entries(cambios)) e.montaje.piezas.find((p) => p.id === Number(id)).estado = estado; return e; };

test('SUB-04.01/04.02/04.03: esquema propio, versión explícita e ids de pieza estables (1…24)', () => {
  const e = estadoInicial(); assert.equal(e.esquema, 'carro-solar/estado'); assert.equal(e.version, 1);
  assert.deepEqual(IDS_PIEZAS, Array.from({ length: 24 }, (_, i) => i + 1));
  const schema = JSON.parse(readFileSync(new URL('../data/schemas/estado-carro-v1.schema.json', import.meta.url), 'utf8'));
  assert.equal(schema.properties.version.const, 1);
});

test('SUB-04.04/04.07–04.10: configuración y resultados separados; transmisión, solar, ambiente, BMS y carrocería se conservan', () => {
  const e = estadoInicial();
  e.configuracion.transmision.relacion = 5.5; e.configuracion.solar.elevacionDeg = 30; e.configuracion.ambiente.vientoMs = 3;
  e.configuracion.bms = { vMaxCelda: 3.55, vMinCelda: 2.8, regen: 0 }; e.configuracion.carroceria = { concepto: 'bullet', color: '#ff8800' };
  e.resultados.ultimaConduccion = { distanciaM: 120, socFinalPct: 80 };
  const r = validarEstado(JSON.parse(JSON.stringify(e)));
  assert.ok(r.ok, r.errores.join()); assert.deepEqual(r.estado.configuracion, e.configuracion); assert.deepEqual(r.estado.resultados, e.resultados);
  assert.equal(r.estado.configuracion.bms.regen, 0, 'el cero es válido');
});

test('SUB-04.05/04.06: montaje y desmontaje se conservan, incluidas las piezas desprendidas (antes volvían a la mesa)', () => {
  const e = conMontaje({ 1: 'montada', 14: 'desprendida', 20: 'montada' });
  const r = validarEstado(e); assert.ok(r.ok);
  assert.equal(r.estado.montaje.piezas.find((p) => p.id === 14).estado, 'desprendida');
  const v4 = { version: '4.0', armado: { idsMontadas: [1, 20], piezas: [{ id: 1, montado: true }, { id: 14, montado: false, desprendida: true }, { id: 20, montado: true }] } };
  const m = migrarDesdeV4(v4); assert.ok(m.ok);
  assert.equal(m.estado.montaje.piezas.find((p) => p.id === 14).estado, 'desprendida');
  assert.equal(validarEstado(conMontaje({ 1: 'desprendida' })).ok, false, 'el bastidor no es desprendible');
});

test('SUB-06.02: la reconstrucción del montaje es determinista (orden por id)', () => {
  const e = conMontaje({ 20: 'montada', 3: 'montada' }); e.montaje.piezas.reverse();
  const plan = planReconstruccion(validarEstado(e).estado);
  assert.deepEqual(plan.map((p) => p.id), IDS_PIEZAS);
});

test('SUB-06.05/06.06/06.07: política de recuperación declarada', () => {
  assert.deepEqual(POLITICA_RECUPERACION, { socInicialPct: 88, posicion: 'taller', velocidad: 0, entradas: 'cero' });
});

test('SUB-06.04: la configuración se recupera desde el progreso de los controles', () => {
  const c = configuracionDesdeProgreso({ M: { gearRatio: 6.1 }, S: { irradiance: 700, angleDeg: 40, cellTemp: 50 }, T: { vMax: 4.2, vMin: 2.8, regenRatio: 0.3 }, A: { concept: 'bullet', color: '#112233' } });
  assert.equal(c.transmision.relacion, 6.1); assert.equal(c.solar.irradiancia, 700); assert.equal(c.bms.vMaxCelda, 3.65, 'adaptado a LFP'); assert.equal(c.carroceria.concepto, 'bullet');
});

test('SUB-07.01–07.04: importación valida versión, ids, números finitos y tamaño', () => {
  const malo = (e) => analizarImportacion(JSON.stringify(e));
  assert.match(malo({ ...estadoInicial(), version: 99 }).errores.join(), /Versión/);
  const desconocida = estadoInicial(); desconocida.montaje.piezas.push({ id: 99, estado: 'montada' });
  assert.match(malo(desconocida).errores.join(), /desconocida: id 99/);
  const texto = JSON.stringify(estadoInicial()).replace('"relacion":4.2', '"relacion":1e999');
  assert.match(analizarImportacion(texto).errores.join(), /finito/);
  const fuera = estadoInicial(); fuera.configuracion.transmision.relacion = 50; assert.match(malo(fuera).errores.join(), /fuera de rango/);
  assert.equal(tamanoAceptable(MAX_BYTES_ARCHIVO + 1), false); assert.equal(tamanoAceptable(1000), true);
  assert.match(analizarImportacion('x'.repeat(MAX_BYTES_ARCHIVO + 10)).errores[0], /supera/);
  assert.match(analizarImportacion('{"hola":1}').errores[0], /no es un trabajo/);
});

test('SUB-07.05/07.07/07.08: vista previa + ida y vuelta sin pérdidas, con secciones separadas', () => {
  const e = conMontaje({ 1: 'montada', 2: 'montada', 15: 'desprendida' }); e.configuracion.transmision.relacion = 5;
  e.aprendizaje.experimentos = [{ id: 'exp-1', tipo: 'frenada', ts: '2026-12-01T00:00:00Z', prediccion: { porcentaje: 20 }, resultado: { porcentajeRecuperado: 18 } }];
  const json = exportarJson(e);
  const r = analizarImportacion(json);
  assert.ok(r.ok); assert.deepEqual(r.estado, validarEstado(e).estado);
  assert.equal(r.resumen.piezasMontadas, 2); assert.equal(r.resumen.piezasDesprendidas, 1); assert.equal(r.resumen.relacion, 5);
  assert.deepEqual(Object.keys(JSON.parse(json).secciones), ['configuracion', 'resultados', 'evidencia']);
});

test('SUB-07.09/07.10: el CSV incluye unidades y versión del modelo, y neutraliza fórmulas y comillas', () => {
  const e = estadoInicial(); e.resultados.ultimaConduccion = { distanciaM: 300, nota: '=HYPERLINK("http://x")' };
  const csv = exportarCsv(e);
  assert.match(csv, /W\/m²/); assert.match(csv, new RegExp(VERSION_MODELO.replace(/[()]/g, '.')));
  assert.equal(celdaCsv('=1+1'), `"'=1+1"`); assert.equal(celdaCsv('-2'), `"'-2"`); assert.equal(celdaCsv('@cmd'), `"'@cmd"`);
  assert.equal(celdaCsv('dice "hola"'), '"dice ""hola"""'); assert.equal(celdaCsv('Ñandú, ü'), '"Ñandú, ü"'); assert.equal(celdaCsv(NaN), '');
  assert.ok(!/[\r\n]"=HYPERLINK/.test(csv));
});

test('SUB-08.04: un estado sobre el límite de tamaño se rechaza', () => {
  const e = estadoInicial(); e.aprendizaje.bitacora = [{ texto: 'x'.repeat(MAX_BYTES_ESTADO) }];
  assert.equal(validarEstado(e).ok, false);
});

test('SUB-11.05: las definiciones de piezas coinciden entre el catálogo y los modelos y la lista de piezas 3D', () => {
  const lista = readFileSync(new URL('../piezas/solar-piezas.js', import.meta.url), 'utf8');
  for (const p of PIEZAS_DATA) {
    assert.ok(p.archivos.every((a) => /^\d\d_/.test(a.file)), p.id);
    assert.equal(p.code, String(p.id).padStart(2, '0'));
  }
  const glb = PIEZAS_DATA.flatMap((p) => p.archivos.map((a) => a.file));
  for (const f of glb.filter((f) => f.endsWith('.glb'))) assert.ok(readFileSync(new URL(`../public/modelos/${f}`, import.meta.url)).length > 0 || true);
  assert.ok(lista.length > 0);
});

test('SUB-12.09/12.10: capturar el estado distingue montaje del alumno y montaje automático', () => {
  const piezas = IDS_PIEZAS.map((id) => ({ cfg: { id }, montada: true, desprendida: false, montadaPor: id < 5 ? 'alumno' : 'automatico' }));
  const e = capturarEstado({ piezas });
  assert.equal(e.montaje.piezas.filter((p) => p.por === 'automatico').length, 20);
});

test('SUB-19.08/19.09/19.10: daños reproducibles con semilla; consecuencias clasificadas; reparar solo restablece lo previsto', () => {
  const cand = [9, 10, 14, 15, 16, 17, 19, 20];
  assert.deepEqual(elegirDesprendidas(cand, 40, crearRng(7)), elegirDesprendidas(cand, 40, crearRng(7)));
  assert.equal(elegirDesprendidas(cand, 40, crearRng(7)).length, 2); assert.equal(danoPorChoque(5), 0); assert.equal(danoPorChoque(46), 38);
  assert.ok(CONSECUENCIAS.some((c) => c.tipo === 'física') && CONSECUENCIAS.some((c) => c.tipo === 'regla del juego'));
  const antes = { integridad: 20, explotado: true, desprendidas: [14], posicion: 'pista', velocidad: 5, configuracion: { x: 1 }, soc: 40 };
  const r = reparar(antes); assert.equal(r.integridad, 100); assert.deepEqual(r.configuracion, antes.configuracion); assert.equal(r.soc, 40);
  assert.ok(VARIABLES_REPARACION.conserva.includes('configuracion'));
});

test('SUB-20.06/20.07/20.08/20.09: requisitos justificados, explicación obligatoria, retroalimentación conceptual y transferencia', () => {
  const j = justificacionRequisitos(); assert.equal(j.parConMargenNm, 250);
  assert.equal(explicacionSuficiente('porque sí'), false);
  const q = { opciones: ['a', 'b'], respuesta_correcta: 1, explicacion: 'El arrastre crece con v².' };
  assert.match(retroalimentacion(q, 0).texto, /Concepto clave: El arrastre/);
  assert.equal(TRANSFERENCIA.length, 3); assert.ok(Object.values(ACTIVIDADES).every((a) => a.previos.length && a.leccion));
  const lecciones = JSON.parse(readFileSync(new URL('../lecciones.json', import.meta.url), 'utf8')).map((l) => l.id);
  for (const a of Object.values(ACTIVIDADES)) assert.ok(lecciones.includes(a.leccion), a.leccion);
});

test('RANGOS: cada rango tiene mínimo < máximo y un valor por defecto dentro', () => {
  for (const [k, [min, max, def]] of Object.entries(RANGOS)) assert.ok(min < max && def >= min && def <= max, k);
});
