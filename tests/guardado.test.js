// Persistencia del cliente del carro (áreas 5 y 6) con un puerto simulado. Misma lógica probada en el submarino.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PROYECTO_ID_DEFECTO, CLAVE_PENDIENTE, ESTADOS_GUARDADO, obtenerAlumnoId, esModoSoloLectura,
  normalizarSnapshot, guardar, cargar, enviarBeaconSnapshot, iniciarAutoguardado
} from '../src/core/guardado.js';
import { ErrorPuerto } from '../src/core/puerto-steam.js';
import { crearAlmacenPrefijado } from '../src/core/almacen-usuario.js';

function storageMock() {
  const map = new Map();
  return { getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k), key: (i) => [...map.keys()][i] ?? null, get length() { return map.size; }, dump: () => Object.fromEntries(map) };
}
/** Servidor simulado con revisiones y 409, igual que server/api.js. */
function puertoMock({ caido = false } = {}) {
  const s = { revision: 0, snapshot: null, envios: [], caido, lento: null };
  return {
    s, tipo: 'local',
    async guardarTrabajo(snapshot, { revisionBase }) {
      if (s.caido) throw new TypeError('Failed to fetch');
      if (s.lento) await s.lento;
      if (s.vencida) throw new ErrorPuerto(401, { error: 'sesion_vencida' });
      if (revisionBase !== null && revisionBase !== undefined && revisionBase !== s.revision) throw new ErrorPuerto(409, { error: 'conflicto', revision: s.revision });
      s.envios.push(snapshot); s.revision++; s.snapshot = snapshot;
      return { ok: true, revision: s.revision, ts_servidor: new Date().toISOString() };
    },
    async cargarTrabajo(alumno) {
      if (s.caido) throw new TypeError('Failed to fetch');
      return { ok: true, snapshot: s.snapshot, revision: s.revision, soloLectura: Boolean(alumno), usuario_id: alumno ?? 'yo' };
    }
  };
}
import { estadoInicial } from '../src/core/estado-carro.js';
const diseno = (casco = 'casco-cilindro-corto') => { const e = estadoInicial(); e.configuracion.carroceria.concepto = { 'casco-cilindro-corto': 'catamaran', 'casco-esfera': 'bullet', 'casco-cilindro-largo': 'highdownforce' }[casco]; e.piezas = { casco: { partId: casco } }; return e; };
const ventana = () => { const l = {}; return { l, addEventListener: (e, f) => { l[e] = f; }, removeEventListener: (e) => { delete l[e]; } }; };

test('normalizarSnapshot incluye proyecto_id y no incluye identidad del alumno (SUB-03.02)', () => {
  const snap = normalizarSnapshot({ ...diseno(), alumno_id: 'otro', usuario_id: 'otro' }, { proyecto_id: PROYECTO_ID_DEFECTO });
  assert.equal(snap.proyecto_id, PROYECTO_ID_DEFECTO);
  assert.equal(snap.alumno_id, undefined); assert.equal(snap.usuario_id, undefined);
});

test('obtenerAlumnoId lee la petición de consulta (?alumno=) en search y hash; es solo una pista', () => {
  assert.equal(obtenerAlumnoId({ search: '?alumno=2530451', hash: '' }), '2530451');
  assert.equal(obtenerAlumnoId({ search: '', hash: '#/ensamblaje?alumno=alum-01' }), 'alum-01');
  assert.equal(esModoSoloLectura({ search: '', hash: '#/ensamblaje' }), false);
});

test('SUB-08.09/05.08: guardar() solo devuelve ok si el servidor confirma; sin red queda en la cola local', async () => {
  const st = storageMock(); const p = puertoMock();
  const r = await guardar(diseno(), { storage: st, puertoImpl: p, revisionBase: 0 });
  assert.equal(r.ok, true); assert.equal(r.remoto, true); assert.equal(r.revision, 1);
  assert.equal(st.getItem(CLAVE_PENDIENTE), null, 'la cola se vacía al confirmar');
  p.s.caido = true;
  const r2 = await guardar(diseno('casco-esfera'), { storage: st, puertoImpl: p, revisionBase: 1 });
  assert.equal(r2.ok, false); assert.equal(r2.local, true); assert.equal(r2.sinConexion, true);
  assert.equal(JSON.parse(st.getItem(CLAVE_PENDIENTE)).snapshot.piezas.casco.partId, 'casco-esfera');
});

test('SUB-06.01/09.02: cargar() devuelve sinTrabajo cuando el servidor no tiene guardado (nunca otro diseño)', async () => {
  const r = await cargar({ storage: storageMock(), puertoImpl: puertoMock() });
  assert.equal(r.ok, true); assert.equal(r.snapshot, null); assert.equal(r.sinTrabajo, true);
  const d = await cargar({ alumno_id: 'alumna-2', storage: storageMock(), puertoImpl: puertoMock() });
  assert.equal(d.snapshot, null); assert.equal(d.soloLectura, true);
});

test('SUB-05.10: una copia local con base antigua no se envía sola; con base vigente se ofrece', async () => {
  const st = storageMock(); const p = puertoMock();
  await guardar(diseno(), { storage: st, puertoImpl: p, revisionBase: 0 }); // rev 1
  st.setItem(CLAVE_PENDIENTE, JSON.stringify({ snapshot: normalizarSnapshot(diseno('casco-esfera')), revision_base: 0 }));
  await guardar(diseno('casco-cilindro-largo'), { storage: storageMock(), puertoImpl: p, revisionBase: 1 }); // otro equipo → rev 2
  const r = await cargar({ storage: st, puertoImpl: p });
  assert.equal(r.revision, 2); assert.equal(r.snapshot.piezas.casco.partId, 'casco-cilindro-largo');
  assert.ok(r.conflictoLocal, 'se marca conflicto, no se sobrescribe'); assert.equal(r.pendienteLocal, undefined);
  assert.equal(p.s.envios.length, 2, 'no se envió la copia antigua');
  st.setItem(CLAVE_PENDIENTE, JSON.stringify({ snapshot: normalizarSnapshot(diseno('casco-esfera')), revision_base: 2 }));
  assert.ok((await cargar({ storage: st, puertoImpl: p })).pendienteLocal);
});

test('SUB-05.09/06.08: sin conexión, cargar() recupera la cola local del usuario', async () => {
  const st = storageMock(); const p = puertoMock({ caido: true });
  await guardar(diseno('casco-esfera'), { storage: st, puertoImpl: p, revisionBase: 3 });
  const r = await cargar({ storage: st, puertoImpl: p });
  assert.equal(r.origen, 'local'); assert.equal(r.sinConexion, true); assert.equal(r.snapshot.piezas.casco.partId, 'casco-esfera');
});

test('SUB-05.10: un cambio durante un envío en curso produce otra revisión al terminar', async () => {
  const st = storageMock(); const p = puertoMock(); let pieza = 'casco-cilindro-corto';
  let soltar; p.s.lento = new Promise((r) => { soltar = r; });
  const ctrl = iniciarAutoguardado(() => diseno(pieza), { storage: st, puertoImpl: p, windowImpl: ventana(), debounceMs: 100 });
  const primero = ctrl.guardarAhora(true);
  pieza = 'casco-esfera';
  const segundo = ctrl.guardarAhora(false); // llega mientras el primero está en curso
  p.s.lento = null; soltar();
  await primero; await segundo; await new Promise((r) => setTimeout(r, 20));
  assert.equal(p.s.revision, 2); assert.equal(p.s.snapshot.piezas.casco.partId, 'casco-esfera');
  assert.equal(ctrl.estado(), ESTADOS_GUARDADO.GUARDADO);
  ctrl.detener();
});

test('SUB-05.07/05.08: estados visibles: pendiente → guardando → guardado; local sin red; conflicto; sesión vencida', async () => {
  const st = storageMock(); const p = puertoMock(); const estados = [];
  const ctrl = iniciarAutoguardado(() => diseno(), { storage: st, puertoImpl: p, windowImpl: ventana(), debounceMs: 100, alCambiarEstado: (i) => estados.push(i.estado) });
  ctrl.notificarCambio(); assert.equal(ctrl.estado(), 'pendiente');
  await new Promise((r) => setTimeout(r, 150)); await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(estados.slice(-3), ['pendiente', 'guardando', 'guardado']);
  p.s.caido = true; await ctrl.guardarAhora(true); assert.equal(ctrl.estado(), 'local');
  p.s.caido = false; p.s.revision = 9; // otro equipo guardó
  const r = await ctrl.guardarAhora(true); assert.equal(r.conflicto, true); assert.equal(ctrl.estado(), 'conflicto');
  assert.equal((await ctrl.guardarAhora(true)).bloqueado, true, 'en conflicto no se sigue guardando solo');
  const res = await ctrl.resolverConflicto('mio', 9); assert.equal(res.ok, true); assert.equal(p.s.revision, 10);
  p.s.vencida = true; await ctrl.guardarAhora(true); assert.equal(ctrl.estado(), 'sesion_vencida');
  p.s.vencida = false; assert.equal((await ctrl.reintentar()).ok, true);
  ctrl.detener();
});

test('SUB-06.08: sendBeacon al cerrar deja la cola local y lleva revision_base', () => {
  const st = storageMock(); const beacons = [];
  const ok = enviarBeaconSnapshot(() => diseno('casco-esfera'), { revisionBase: 4, storage: st, puertoImpl: puertoMock(), navigatorImpl: { sendBeacon: (u, b) => { beacons.push({ u, b }); return true; } } });
  assert.equal(ok, true); assert.equal(beacons[0].u, 'api/guardado');
  const pend = JSON.parse(st.getItem(CLAVE_PENDIENTE)); assert.equal(pend.revision_base, 4); assert.equal(pend.snapshot.origen, 'cierre');
});

test('SUB-09.04/09.09: en solo lectura no hay autoguardado, beacon ni escrituras', async () => {
  const p = puertoMock(); const st = storageMock();
  const ctrl = iniciarAutoguardado(() => diseno(), { soloLectura: true, storage: st, puertoImpl: p, windowImpl: ventana() });
  assert.equal(ctrl.activo, false); assert.equal(ctrl.enviarBeacon(), false);
  assert.equal((await ctrl.guardarAhora(true)).bloqueado, true);
  assert.equal((await guardar(diseno(), { soloLectura: true, storage: st, puertoImpl: p })).bloqueado, true);
  assert.equal(p.s.envios.length, 0); assert.equal(st.length, 0);
});

test('SUB-05.02/03.10: el almacén por usuario aísla claves entre cuentas y proyectos (casa, carro…)', () => {
  const base = storageMock();
  const a = crearAlmacenPrefijado('carro.carro-solar.u.alumno-demo.', base);
  const b = crearAlmacenPrefijado('carro.carro-solar.u.alumna-2.', base);
  const casa = crearAlmacenPrefijado('carro.casa.u.alumno-demo.', base);
  a.setItem('bitacora', '{"x":1}');
  assert.equal(b.getItem('bitacora'), null); assert.equal(casa.getItem('bitacora'), null);
  assert.equal(a.length, 1); assert.equal(a.key(0), 'bitacora');
  a.clear(); assert.equal(base.length, 0);
});
