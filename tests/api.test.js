// Nivel API: servidor de demostración con HTTP real y carpeta temporal (áreas 3, 5, 8, 9, 10, 21, 22).
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtemp, mkdir, copyFile, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crearApi } from '../server/api.js';
import { estadoInicial } from '../src/core/estado-carro.js';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
async function entorno({ usuarioDemo = null, ttlSesionMs, ahora } = {}) {
  const raiz = await mkdtemp(join(tmpdir(), 'carro-api-'));
  await mkdir(join(raiz, 'data', 'db'), { recursive: true });
  await copyFile(join(RAIZ, 'data', 'db', 'usuarios.json'), join(raiz, 'data', 'db', 'usuarios.json'));
  const api = crearApi({ raiz, usuarioDemo, ttlSesionMs, ahora });
  const srv = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    const leer = async () => { const c = []; for await (const x of req) c.push(x); return Buffer.concat(c).toString('utf8'); };
    const env = (code, obj, h = {}) => { res.writeHead(code, { 'Content-Type': 'application/json', ...h }); res.end(JSON.stringify(obj)); };
    if (!(await api.atender(req, res, url, leer, env))) { res.writeHead(404); res.end(); }
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  const cliente = () => {
    let cookie = '';
    const pedir = async (ruta, { method = 'GET', body, raw } = {}) => {
      const r = await fetch(base + ruta, { method, headers: { ...(cookie ? { cookie } : {}), 'Content-Type': 'application/json' }, body: raw ?? (body === undefined ? undefined : JSON.stringify(body)) });
      const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0];
      return { status: r.status, json: await r.json().catch(() => null) };
    };
    return { pedir, entrar: (id) => pedir('/api/sesion', { method: 'POST', body: { usuario_id: id } }), salir: async () => { await pedir('/api/sesion', { method: 'DELETE' }); cookie = ''; } };
  };
  return { raiz, cliente, cerrar: async () => { srv.close(); await rm(raiz, { recursive: true, force: true }); } };
}
const estado = (relacion = 4.2) => { const e = estadoInicial(); e.configuracion.transmision.relacion = relacion; e.montaje.piezas[0].estado = 'montada'; e.montaje.piezas[0].por = 'alumno'; return e; };

test('SUB-03.02/03.05/03.10: sin sesión se exige acceso; cambiar de cuenta no recupera avances ajenos', async () => {
  const e = await entorno();
  try {
    assert.equal((await e.cliente().pedir('/api/contexto')).status, 401);
    const nav = e.cliente(); await nav.entrar('alumno-demo');
    await nav.pedir('/api/guardado', { method: 'POST', body: { snapshot: estado(6) } });
    await nav.salir(); await nav.entrar('alumna-2');
    assert.equal((await nav.pedir('/api/guardado')).json.snapshot, null);
  } finally { await e.cerrar(); }
});

test('SUB-03.03/03.04/08.01–08.03: roles reales; el docente solo lee a su grupo; el administrador lee a todos; nadie más escribe', async () => {
  const e = await entorno();
  try {
    const a = e.cliente(); await a.entrar('alumno-demo'); await a.pedir('/api/guardado', { method: 'POST', body: { snapshot: estado(5) } });
    const d = e.cliente(); await d.entrar('docente-demo');
    const ctx = (await d.pedir('/api/contexto?alumno=alumno-demo')).json;
    assert.equal(ctx.usuario.rol, 'docente'); assert.equal(ctx.soloLectura, true); assert.equal(ctx.alumnoConsultado.nombre, 'Alumno de demostración');
    assert.equal((await d.pedir('/api/guardado?alumno=alumno-demo')).json.snapshot.configuracion.transmision.relacion, 5);
    assert.equal((await d.pedir('/api/guardado?alumno=alumno-b1')).status, 403);
    assert.equal((await d.pedir('/api/guardado', { method: 'POST', body: { snapshot: estado(), soloLectura: false } })).status, 403);
    const adm = e.cliente(); await adm.entrar('admin-demo');
    assert.equal((await adm.pedir('/api/guardado?alumno=alumno-b1')).status, 200);
    assert.equal((await adm.pedir('/api/guardado?alumno=alumno-demo', { method: 'POST', body: { snapshot: estado() } })).status, 403);
    assert.equal((await a.pedir('/api/guardado?alumno=alumna-2')).status, 403, 'un alumno no consulta a otro');
  } finally { await e.cerrar(); }
});

test('SUB-08.04/08.05: el servidor valida esquema, rangos, ids y tamaño del estado', async () => {
  const e = await entorno();
  try {
    const a = e.cliente(); await a.entrar('alumno-demo');
    const malo = estado(); malo.configuracion.transmision.relacion = 99;
    const r = await a.pedir('/api/guardado', { method: 'POST', body: { snapshot: malo } });
    assert.equal(r.status, 422); assert.match(r.json.detalles.join(), /fuera de rango/);
    const ids = estado(); ids.montaje.piezas.push({ id: 77, estado: 'montada' });
    assert.equal((await a.pedir('/api/guardado', { method: 'POST', body: { snapshot: ids } })).status, 422);
    const grande = estado(); grande.aprendizaje.bitacora = [{ texto: 'x'.repeat(300 * 1024) }];
    assert.equal((await a.pedir('/api/guardado', { method: 'POST', body: { snapshot: grande } })).status, 413);
  } finally { await e.cerrar(); }
});

test('SUB-08.06/08.10: proyectos inexistentes → 404; cada proyecto tiene su archivo', async () => {
  const e = await entorno();
  try {
    const a = e.cliente(); await a.entrar('alumno-demo');
    assert.equal((await a.pedir('/api/guardado?proyecto=casa-no-existe')).status, 404);
    await a.pedir('/api/guardado', { method: 'POST', body: { snapshot: estado() } });
    assert.deepEqual((await readdir(join(e.raiz, 'data', 'guardado'))).filter((f) => f.endsWith('.json')), ['carro-solar--alumno-demo.json']);
  } finally { await e.cerrar(); }
});

test('SUB-08.08/08.09: identificadores manipulados no dan acceso; un 403 nunca se presenta como guardado', async () => {
  const e = await entorno();
  try {
    const a = e.cliente(); await a.entrar('alumno-demo');
    const r = await a.pedir('/api/guardado?alumno=alumna-2', { method: 'POST', body: { alumno_id: 'alumna-2', snapshot: { ...estado(), usuario_id: 'alumna-2' } } });
    assert.equal(r.status, 200); assert.equal(r.json.revision, 1);
    assert.deepEqual((await readdir(join(e.raiz, 'data', 'guardado'))).filter((f) => f.endsWith('.json')), ['carro-solar--alumno-demo.json']);
    const d = e.cliente(); await d.entrar('docente-demo');
    const neg = await d.pedir('/api/guardado', { method: 'POST', body: { snapshot: estado() } });
    assert.equal(neg.status, 403); assert.equal(neg.json.ok, false); assert.equal(neg.json.revision, undefined);
  } finally { await e.cerrar(); }
});

test('SUB-05.10/05.09: revisiones con conflicto 409; guardados concurrentes de dos alumnos no se mezclan', async () => {
  const e = await entorno();
  try {
    const a = e.cliente(); await a.entrar('alumno-demo'); const b = e.cliente(); await b.entrar('alumna-2');
    await Promise.all(Array.from({ length: 10 }, (_, i) => [a.pedir('/api/guardado', { method: 'POST', body: { snapshot: estado(3 + i * 0.1) } }), b.pedir('/api/guardado', { method: 'POST', body: { snapshot: estado(7) } })]).flat());
    assert.equal((await a.pedir('/api/guardado')).json.revision, 10); assert.equal((await b.pedir('/api/guardado')).json.snapshot.configuracion.transmision.relacion, 7);
    const viejo = await a.pedir('/api/guardado', { method: 'POST', body: { snapshot: estado(2.5), revision_base: 3 } });
    assert.equal(viejo.status, 409); assert.equal(viejo.json.revision, 10);
  } finally { await e.cerrar(); }
});

test('SUB-05.03/05.04: cuestionario y avance de lecciones en el servidor, por alumno', async () => {
  const e = await entorno();
  try {
    const a = e.cliente(); await a.entrar('alumno-demo');
    await a.pedir('/api/cuestionario', { method: 'POST', body: { respuestas: { 'MOD-01-0': 1, malo: 'x' } } });
    await a.pedir('/api/avance', { method: 'POST', body: { leccion: 'MOD-02' } });
    const av = (await a.pedir('/api/avance')).json;
    assert.deepEqual(av.cuestionario, { 'MOD-01-0': 1 }); assert.deepEqual(av.leccionesVistas, ['MOD-02']);
    const b = e.cliente(); await b.entrar('alumna-2'); assert.deepEqual((await b.pedir('/api/avance')).json.cuestionario, {});
  } finally { await e.cerrar(); }
});

test('SUB-10.01–10.09: entrega con versión fijada, configuración, idempotencia, comentarios y resultados para el alumno', async () => {
  const e = await entorno();
  try {
    const a = e.cliente(); await a.entrar('alumno-demo'); const d = e.cliente(); await d.entrar('docente-demo');
    const g = await a.pedir('/api/guardado', { method: 'POST', body: { snapshot: estado(5.5) } });
    const cuerpo = { clave_idempotencia: 'k'.repeat(24), revision: g.json.revision, resultados: [{ expedicion_id: 'exp-1', escenarioId: 'pista', dictamen: 'ok', detalle: { configuracion: { transmision: { relacion: 5.5 } } } }] };
    const rs = await Promise.all(Array.from({ length: 4 }, () => a.pedir('/api/entregas', { method: 'POST', body: cuerpo })));
    assert.equal(new Set(rs.map((r) => r.json.entrega.entrega_id)).size, 1);
    const id = rs[0].json.entrega.entrega_id;
    await a.pedir('/api/guardado', { method: 'POST', body: { snapshot: estado(2.5) } });
    assert.equal((await d.pedir(`/api/entregas/${id}/diseno?alumno=alumno-demo`)).json.snapshot.configuracion.transmision.relacion, 5.5);
    await d.pedir(`/api/entregas/${id}/revision?alumno=alumno-demo`, { method: 'POST', body: { accion: 'devolver', comentario: 'Justifica la relación 5,5' } });
    const vistas = (await a.pedir('/api/entregas')).json.entregas;
    assert.equal(vistas[0].estado, 'devuelto'); assert.equal(vistas[0].comentarios[0].texto, 'Justifica la relación 5,5');
    assert.equal(vistas[0].resultados[0].detalle.configuracion.transmision.relacion, 5.5);
  } finally { await e.cerrar(); }
});

test('SUB-21.01/21.04: telemetría atribuida a la sesión y sin duplicados al reenviar', async () => {
  const e = await entorno();
  try {
    const a = e.cliente(); await a.entrar('alumno-demo');
    const lote = JSON.stringify({ ts: new Date().toISOString(), evento: 'prediccion', evento_id: 'ev-1', alumno_id: 'otro' });
    await a.pedir('/api/telemetry', { method: 'POST', raw: lote }); const r2 = await a.pedir('/api/telemetry', { method: 'POST', raw: lote });
    assert.equal(r2.json.duplicados, 1);
    const [f] = await readdir(join(e.raiz, 'data', 'telemetry', 'alumno-demo'));
    const lineas = (await readFile(join(e.raiz, 'data', 'telemetry', 'alumno-demo', f), 'utf8')).trim().split('\n');
    assert.equal(lineas.length, 1); assert.equal(JSON.parse(lineas[0]).usuario_id, 'alumno-demo');
  } finally { await e.cerrar(); }
});

test('SUB-03.06: una sesión vencida responde 401 sesion_vencida', async () => {
  let t = 1e6; const e = await entorno({ ttlSesionMs: 1000, ahora: () => t });
  try { const a = e.cliente(); await a.entrar('alumno-demo'); t += 5000; const r = await a.pedir('/api/guardado'); assert.equal(r.status, 401); assert.equal(r.json.error, 'sesion_vencida'); }
  finally { await e.cerrar(); }
});
