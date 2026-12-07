// API del servidor de DEMOSTRACIÓN del carro solar (áreas 3, 5, 8, 9, 10, 21 y 22).
//
// Reglas que cumple (ver docs/especificaciones/):
//  - La identidad sale SIEMPRE de la sesión del servidor (cookie HttpOnly). Los campos alumno_id, usuario_id,
//    soloLectura, modo o rol que envíe el cliente se ignoran para autorizar (SUB-03.02, 03.03, 03.04).
//  - Un alumno solo lee y escribe su propio trabajo. Un docente solo LEE el trabajo de alumnos de sus grupos
//    y nunca escribe en él (SUB-08.01, 08.02, 08.03, 09.09).
//  - Cada trabajo vive en un archivo por proyecto y usuario; no hay archivos generales ni respaldos ajenos
//    (SUB-08.01, 08.02). Cada guardado aceptado recibe una revisión; si la base no coincide → 409 (SUB-05.10).
//  - La instantánea se valida (estructura, tamaño, piezas y materiales existentes) (SUB-08.04).
//  - Entregas con revisión fijada, huella SHA-256, idempotencia y ciclo entregado → devuelto → calificado (ESP-05).
//
// En STEAM este archivo NO se usa: src/core/PuertoSteam.js cambia a la implementación de la plataforma.
import { readFile, writeFile, appendFile, mkdir, rename, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { randomBytes, createHash, randomUUID } from 'node:crypto';
import { validarEstado } from '../src/core/estado-carro.js';

export const PROYECTO_ID = 'carro-solar';
/** Proyectos que atiende esta API; cualquier otro → 404 (SUB-08.06). */
export const PROYECTOS_DISPONIBLES = Object.freeze(['carro-solar']);
/** Id en STEAM (manifest.steam.proyectoId). Mientras STEAM no asigne otro, coincide con el textual (SUB-02.01). */
export const PROYECTO_STEAM_ID = 'carro-solar';
export const MAX_INSTANTANEA_BYTES = 256 * 1024;
export const MAX_PIEZAS = 128;

export const seguro = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9-_]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);

export class ErrorApi extends Error {
  constructor(estado, codigo, mensaje, extra = {}) { super(mensaje); this.estado = estado; this.codigo = codigo; this.extra = extra; }
}

async function leerJSON(ruta, defecto = null) {
  try { return JSON.parse(await readFile(ruta, 'utf8')); }
  catch (e) { if (e.code === 'ENOENT') return defecto; throw e; }
}
async function escribirJSON(ruta, datos) {
  await mkdir(join(ruta, '..'), { recursive: true });
  const tmp = `${ruta}.${process.pid}.${randomBytes(4).toString('hex')}.tmp`;
  await writeFile(tmp, JSON.stringify(datos, null, 2) + '\n');
  await rename(tmp, ruta); // escritura atómica
}

/** Serializa operaciones por clave (un alumno = una cola) para que dos escrituras no se mezclen (SUB-05.10). */
class Colas {
  constructor() { this.m = new Map(); }
  run(clave, fn) {
    const prev = this.m.get(clave) ?? Promise.resolve();
    const sig = prev.then(fn);
    const cola = sig.catch(() => {}).then(() => { if (this.m.get(clave) === cola) this.m.delete(clave); });
    this.m.set(clave, cola);
    return sig;
  }
}

export const huella = (obj) => createHash('sha256').update(JSON.stringify(obj)).digest('hex');
/** Huella del contenido (sin marcas de tiempo ni identidad) para no crear revisiones idénticas. */
const huellaContenido = (s) => { const { ts, origen, proyecto_id, usuario_id, ...resto } = s ?? {}; return huella(resto); };

/**
 * Crea la API. `raiz` es la carpeta del proyecto (permite pruebas con una copia temporal).
 * @param {{ raiz: string, usuarioDemo?: string|null, ttlSesionMs?: number, ahora?: () => number }} op
 */
export function crearApi({ raiz, usuarioDemo = 'alumno-demo', ttlSesionMs = 8 * 3600 * 1000, ahora = () => Date.now() } = {}) {
  const dir = (...p) => join(raiz, 'data', ...p);
  const sesiones = new Map(); // token → { usuarioId, expira }
  const colas = new Colas();
  let usuariosCache = null;

  async function usuarios() {
    if (!usuariosCache) usuariosCache = (await leerJSON(dir('db', 'usuarios.json'), { usuarios: [] })).usuarios ?? [];
    return usuariosCache;
  }
  const buscarUsuario = async (id) => (await usuarios()).find((u) => u.id === id) ?? null;

  // ------------------------------------------------------------------ sesiones (SUB-03.01, 03.06)
  function leerCookie(req, nombre) {
    const c = req.headers?.cookie ?? '';
    for (const parte of c.split(';')) {
      const [k, ...v] = parte.trim().split('=');
      if (k === nombre) return decodeURIComponent(v.join('='));
    }
    return null;
  }
  function crearSesion(usuarioId) {
    const token = randomBytes(24).toString('hex');
    sesiones.set(token, { usuarioId, expira: ahora() + ttlSesionMs });
    return token;
  }
  const cookieSesion = (token, maxAgeS) => `nx_sesion=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAgeS}`;

  /** Devuelve { usuario, setCookie? }. Lanza 401 si no hay sesión válida. */
  async function sesion(req) {
    const token = leerCookie(req, 'nx_sesion');
    if (token) {
      const s = sesiones.get(token);
      if (!s) throw new ErrorApi(401, 'sesion_invalida', 'La sesión no es válida. Vuelve a iniciar sesión.');
      if (s.expira <= ahora()) { sesiones.delete(token); throw new ErrorApi(401, 'sesion_vencida', 'Tu sesión venció. Vuelve a iniciar sesión; tus cambios pendientes se conservan en este equipo.'); }
      const usuario = await buscarUsuario(s.usuarioId);
      if (!usuario) throw new ErrorApi(401, 'sesion_invalida', 'Usuario inexistente.');
      return { usuario };
    }
    // Modo demostración: sin cookie, el SERVIDOR asigna la cuenta demo configurada (nunca la elige el cliente).
    if (usuarioDemo) {
      const usuario = await buscarUsuario(usuarioDemo);
      if (usuario) {
        const t = crearSesion(usuario.id);
        return { usuario, setCookie: cookieSesion(t, Math.round(ttlSesionMs / 1000)) };
      }
    }
    throw new ErrorApi(401, 'sin_sesion', 'Inicia sesión para continuar.');
  }

  /** Dueño efectivo de una lectura: el propio alumno, o el alumno consultado si el docente tiene derecho. */
  async function duenoLectura(usuario, alumnoPedido) {
    if (usuario.rol === 'alumno') {
      if (alumnoPedido && seguro(alumnoPedido) !== usuario.id) throw new ErrorApi(403, 'prohibido', 'No puedes consultar el trabajo de otro alumno.');
      return { dueno: usuario, soloLectura: false };
    }
    if (usuario.rol === 'docente' || usuario.rol === 'administrador') {
      if (!alumnoPedido) throw new ErrorApi(400, 'falta_alumno', 'Indica qué alumno quieres consultar.');
      const alumno = await buscarUsuario(seguro(alumnoPedido));
      if (!alumno || alumno.rol !== 'alumno') throw new ErrorApi(404, 'alumno_inexistente', 'Ese alumno no existe.');
      if (usuario.rol === 'docente' && !(usuario.grupos ?? []).includes(alumno.grupo)) throw new ErrorApi(403, 'prohibido', 'Ese alumno no pertenece a tus grupos.');
      return { dueno: alumno, soloLectura: true };
    }
    throw new ErrorApi(403, 'prohibido', 'Rol sin acceso.');
  }
  function soloAlumno(usuario) {
    if (usuario.rol !== 'alumno') throw new ErrorApi(403, 'solo_lectura', 'La revisión (docente o administrador) es de solo lectura: no se guarda nada en el trabajo del alumno.');
  }

  // ------------------------------------------------------------------ validación de instantánea (SUB-08.04)
  /** Misma validación que el cliente (src/core/estado-carro.js): esquema, versión, ids, números finitos, rangos y tamaño (SUB-08.04, 08.05). */
  async function validarInstantanea(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new ErrorApi(422, 'estado_invalido', 'El estado debe ser un objeto.');
    const bytes = Buffer.byteLength(JSON.stringify(raw));
    if (bytes > MAX_INSTANTANEA_BYTES) throw new ErrorApi(413, 'estado_grande', `El estado ocupa ${bytes} bytes (máximo ${MAX_INSTANTANEA_BYTES}).`);
    const { alumno_id, usuario_id, proyecto_id, origen, ts, revision, revision_base, soloLectura, ...resto } = raw;
    const r = validarEstado(resto);
    if (!r.ok) throw new ErrorApi(422, 'estado_invalido', 'El estado del carro no es válido.', { detalles: r.errores });
    return { ...r.estado, origen: typeof origen === 'string' ? origen.slice(0, 40) : 'manual' };
  }

  // ------------------------------------------------------------------ guardado por usuario (ESP-04)
  const archGuardado = (u) => dir('guardado', `${PROYECTO_ID}--${u}.json`);
  const archRevision = (u, r) => dir('guardado', 'historial', `${PROYECTO_ID}--${u}`, `r${String(r).padStart(6, '0')}.json`);

  async function leerTrabajo(usuarioId) {
    return leerJSON(archGuardado(usuarioId), null);
  }
  async function guardarTrabajo(usuario, cuerpo) {
    soloAlumno(usuario);
    const snapshot = await validarInstantanea(cuerpo?.snapshot ?? cuerpo?.data ?? cuerpo);
    const base = cuerpo?.revision_base;
    return colas.run(`guardado:${usuario.id}`, async () => {
      const actual = await leerTrabajo(usuario.id);
      const revActual = actual?.revision ?? 0;
      if (base !== undefined && base !== null && Number(base) !== revActual) {
        throw new ErrorApi(409, 'conflicto', 'Hay una versión más reciente de tu trabajo guardada en el servidor.', { revision: revActual, ts_servidor: actual?.ts_servidor ?? null });
      }
      if (actual && huellaContenido(actual.snapshot) === huellaContenido(snapshot)) {
        return { ok: true, revision: revActual, ts_servidor: actual.ts_servidor, sinCambios: true };
      }
      const registro = {
        proyecto_id: PROYECTO_ID, usuario_id: usuario.id, revision: revActual + 1, ts_servidor: new Date(ahora()).toISOString(),
        origen: String(cuerpo?.origen ?? snapshot.origen ?? 'manual').slice(0, 40),
        snapshot: { ...snapshot, proyecto_id: PROYECTO_ID, usuario_id: usuario.id }
      };
      await escribirJSON(archRevision(usuario.id, registro.revision), registro);
      await escribirJSON(archGuardado(usuario.id), registro);
      return { ok: true, revision: registro.revision, ts_servidor: registro.ts_servidor };
    });
  }

  // ------------------------------------------------------------------ avance de lecciones y cuestionario por proyecto (SUB-05.03, 05.04)
  const archAvance = (u) => dir('avance', `${PROYECTO_ID}--${u}.json`);
  const avanceInicial = () => ({ proyecto_id: PROYECTO_ID, leccionesVistas: [], cuestionario: {} });
  async function actualizarAvance(usuario, payload) {
    soloAlumno(usuario);
    return colas.run(`avance:${usuario.id}`, async () => {
      const st = { ...avanceInicial(), ...(await leerJSON(archAvance(usuario.id), {})) };
      if (typeof payload?.leccion === 'string' && /^MOD-\d\d$/.test(payload.leccion) && !st.leccionesVistas.includes(payload.leccion)) st.leccionesVistas.push(payload.leccion);
      if (payload?.respuestas && typeof payload.respuestas === 'object') {
        for (const [k, v] of Object.entries(payload.respuestas)) if (/^[A-Za-z0-9_-]{1,40}$/.test(k) && Number.isInteger(v) && v >= 0 && v < 10) st.cuestionario[k] = v;
      }
      st.usuario_id = usuario.id; st.ts_servidor = new Date(ahora()).toISOString();
      await escribirJSON(archAvance(usuario.id), st);
      return st;
    });
  }

  // ------------------------------------------------------------------ telemetría (SUB-21.02, 21.04)
  const SESION_SERVIDOR = new Date(ahora()).toISOString().slice(0, 10);
  const vistos = new Map(); // usuario → Set(evento_id) (idempotencia)
  async function recibirTelemetria(usuario, cuerpo) {
    const lineas = String(cuerpo ?? '').trim().split(/\r?\n/).filter(Boolean);
    if (!lineas.length) throw new ErrorApi(400, 'vacia', 'Telemetría vacía');
    if (lineas.length > 500) throw new ErrorApi(413, 'lote_grande', 'Demasiadas muestras en un lote');
    const set = vistos.get(usuario.id) ?? new Set(); vistos.set(usuario.id, set);
    const salida = []; const aceptados = []; let duplicados = 0;
    for (const l of lineas) {
      let m; try { m = JSON.parse(l); } catch { throw new ErrorApi(400, 'jsonl_invalido', 'JSONL de telemetría inválido'); }
      if (!m || typeof m !== 'object' || Array.isArray(m) || typeof m.ts !== 'string' || !Number.isFinite(Date.parse(m.ts))) throw new ErrorApi(400, 'muestra_invalida', 'Muestra de telemetría inválida');
      if (m.evento_id) {
        const id = String(m.evento_id).slice(0, 80);
        if (set.has(id)) { duplicados++; aceptados.push(id); continue; }
        set.add(id); aceptados.push(id);
      }
      const { alumno_id, usuario_id, ...resto } = m; // identidad del servidor, no la declarada
      salida.push(JSON.stringify({ ...resto, usuario_id: usuario.id, rol: usuario.rol, proyecto_id: PROYECTO_ID }));
    }
    if (salida.length) {
      await mkdir(dir('telemetry', usuario.id), { recursive: true });
      await appendFile(dir('telemetry', usuario.id, `${SESION_SERVIDOR}.jsonl`), salida.join('\n') + '\n');
    }
    return { ok: true, recibidos: lineas.length, aceptados, duplicados };
  }

  // ------------------------------------------------------------------ entregas (ESP-05)
  const archEntregas = (u) => dir('entregas', `${PROYECTO_ID}--${u}.json`);
  const leerEntregas = async (u) => (await leerJSON(archEntregas(u), { entregas: [] })).entregas ?? [];
  async function estadoProyecto(usuarioId) {
    const entregas = await leerEntregas(usuarioId);
    const ultima = entregas.at(-1);
    if (ultima) return { estado: ultima.estado, entrega: resumenEntrega(ultima) };
    const trabajo = await leerTrabajo(usuarioId);
    return { estado: trabajo ? 'en_curso' : 'sin_iniciar', revision: trabajo?.revision ?? null };
  }
  const resumenEntrega = (e) => ({ entrega_id: e.entrega_id, numero: e.numero, estado: e.estado, revision: e.revision, ts_entrega: e.ts_entrega, comentarios: e.comentarios?.length ?? 0 });

  async function crearEntrega(usuario, cuerpo) {
    soloAlumno(usuario);
    const clave = String(cuerpo?.clave_idempotencia ?? '');
    if (clave.length < 16) throw new ErrorApi(400, 'falta_clave', 'Falta la clave de idempotencia.');
    const resultados = Array.isArray(cuerpo?.resultados) ? cuerpo.resultados.slice(0, 50) : [];
    if (!resultados.length) throw new ErrorApi(422, 'sin_resultados', 'Elige al menos un resultado para entregar.');
    return colas.run(`guardado:${usuario.id}`, async () => {
      const entregas = await leerEntregas(usuario.id);
      const repetida = entregas.find((e) => e.clave_idempotencia === clave);
      if (repetida) return { ok: true, repetida: true, entrega: repetida };
      const ultima = entregas.at(-1);
      if (ultima && ultima.estado !== 'devuelto') throw new ErrorApi(409, 'ya_entregado', `Ya tienes una entrega en estado «${ultima.estado}». Solo puedes volver a entregar si el docente la devuelve.`);
      const trabajo = await leerTrabajo(usuario.id);
      if (!trabajo) throw new ErrorApi(409, 'sin_guardado', 'Guarda tu trabajo antes de entregar.');
      if (cuerpo?.revision !== undefined && Number(cuerpo.revision) !== trabajo.revision) throw new ErrorApi(409, 'revision_distinta', 'Tu trabajo cambió en el servidor; guarda de nuevo antes de entregar.', { revision: trabajo.revision });
      const entrega = {
        entrega_id: randomUUID(), numero: entregas.length + 1, estado: 'entregado', clave_idempotencia: clave,
        revision: trabajo.revision, huella: huella(trabajo.snapshot), ts_entrega: new Date(ahora()).toISOString(),
        resultados: resultados.map((r) => ({ expedicion_id: String(r?.expedicion_id ?? r?.id ?? '').slice(0, 80), escenarioId: String(r?.escenarioId ?? '').slice(0, 60), dictamen: String(r?.dictamen ?? '').slice(0, 200), ts: r?.ts ?? null, detalle: r?.detalle ?? null })),
        predicciones: Array.isArray(cuerpo?.predicciones) ? cuerpo.predicciones.slice(0, 100) : [],
        explicaciones: Array.isArray(cuerpo?.explicaciones) ? cuerpo.explicaciones.slice(0, 20).map((x) => ({ pregunta: String(x?.pregunta ?? '').slice(0, 300), respuesta: String(x?.respuesta ?? '').slice(0, 4000) })) : [],
        comentarios: [], historial: [{ estado: 'entregado', ts: new Date(ahora()).toISOString(), por: usuario.id }]
      };
      entregas.push(entrega);
      await escribirJSON(archEntregas(usuario.id), { proyecto_id: PROYECTO_ID, usuario_id: usuario.id, entregas });
      return { ok: true, entrega };
    });
  }

  async function revisarEntrega(usuario, entregaId, cuerpo) {
    if (usuario.rol === 'alumno') throw new ErrorApi(403, 'prohibido', 'Solo un docente revisa entregas.');
    const { dueno } = await duenoLectura(usuario, cuerpo?.alumno);
    return colas.run(`guardado:${dueno.id}`, async () => {
      const entregas = await leerEntregas(dueno.id);
      const e = entregas.find((x) => x.entrega_id === entregaId);
      if (!e) throw new ErrorApi(404, 'entrega_inexistente', 'Entrega no encontrada.');
      const ts = new Date(ahora()).toISOString();
      const accion = cuerpo?.accion;
      if (cuerpo?.comentario) {
        const ref = cuerpo?.referencia && typeof cuerpo.referencia === 'object' ? { tipo: String(cuerpo.referencia.tipo ?? 'general').slice(0, 20), id: String(cuerpo.referencia.id ?? '').slice(0, 80) } : { tipo: 'general', id: '' };
        e.comentarios.push({ autor_id: usuario.id, autor: usuario.nombre, texto: String(cuerpo.comentario).slice(0, 4000), ts, referencia: ref });
      }
      if (accion === 'devolver') { if (e.estado === 'calificado') throw new ErrorApi(409, 'calificada', 'La entrega ya está calificada.'); e.estado = 'devuelto'; }
      else if (accion === 'calificar') { e.estado = 'calificado'; e.calificacion = { nivel: String(cuerpo?.nivel ?? '').slice(0, 40), rubrica: cuerpo?.rubrica ?? null, ts, por: usuario.id }; }
      else if (accion === 'reabrir') { e.estado = 'devuelto'; }
      else if (accion && accion !== 'comentar') throw new ErrorApi(400, 'accion_invalida', 'Acción no válida.');
      if (accion && accion !== 'comentar') e.historial.push({ estado: e.estado, ts, por: usuario.id });
      await escribirJSON(archEntregas(dueno.id), { proyecto_id: PROYECTO_ID, usuario_id: dueno.id, entregas });
      return { ok: true, entrega: e };
    });
  }

  async function disenoEntregado(usuario, entregaId, alumnoPedido) {
    const { dueno } = await duenoLectura(usuario, alumnoPedido);
    const e = (await leerEntregas(dueno.id)).find((x) => x.entrega_id === entregaId);
    if (!e) throw new ErrorApi(404, 'entrega_inexistente', 'Entrega no encontrada.');
    const rev = await leerJSON(archRevision(dueno.id, e.revision), null);
    if (!rev) throw new ErrorApi(410, 'revision_perdida', 'No se encontró la revisión entregada.');
    if (huella(rev.snapshot) !== e.huella) throw new ErrorApi(500, 'huella_distinta', 'La revisión entregada no coincide con su huella.');
    return { ok: true, entrega: resumenEntrega(e), revision: rev.revision, ts_servidor: rev.ts_servidor, snapshot: rev.snapshot };
  }

  // ------------------------------------------------------------------ lecciones: revisión docente y reutilización (SUB-22.07, 22.09)
  // El docente NO escribe en el trabajo del alumno: su revisión es un registro propio (data/revisiones/…).
  const archRevLecciones = (u) => dir('revisiones', `${PROYECTO_ID}--${u}.json`);
  const leerRevLecciones = async (u) => leerJSON(archRevLecciones(u), { revisiones: {}, usos: {} });
  async function revisarLeccion(usuario, alumnoPedido, cuerpo) {
    if (usuario.rol === 'alumno') throw new ErrorApi(403, 'prohibido', 'Solo un docente revisa lecciones.');
    const { dueno } = await duenoLectura(usuario, alumnoPedido);
    const id = String(cuerpo?.leccion_id ?? '').slice(0, 60);
    const estado = ['revisada', 'aprobada', 'corregir'].includes(cuerpo?.estado) ? cuerpo.estado : null;
    if (!id || !estado) throw new ErrorApi(400, 'datos', 'Faltan leccion_id o estado.');
    return colas.run(`rev:${dueno.id}`, async () => {
      const r = await leerRevLecciones(dueno.id);
      r.revisiones[id] = { estado, comentario: String(cuerpo?.comentario ?? '').slice(0, 2000), version: Number(cuerpo?.version) || null, por: usuario.id, ts: new Date(ahora()).toISOString() };
      await escribirJSON(archRevLecciones(dueno.id), r);
      return { ok: true, revision: r.revisiones[id] };
    });
  }
  /** Lecciones aprobadas de compañeros del mismo grupo (solo texto de la lección y nombre del autor). */
  async function leccionesGrupo(usuario) {
    const grupo = usuario.rol === 'alumno' ? [usuario.grupo] : (usuario.grupos ?? []);
    const companeros = (await usuarios()).filter((u) => u.rol === 'alumno' && grupo.includes(u.grupo) && u.id !== usuario.id);
    const out = [];
    for (const c of companeros) {
      const [t, rev] = await Promise.all([leerTrabajo(c.id), leerRevLecciones(c.id)]);
      for (const l of t?.snapshot?.aprendizaje?.lecciones ?? []) {
        if (rev.revisiones?.[l.id]?.estado !== 'aprobada') continue;
        out.push({ autor_id: c.id, autor: c.nombre, id: l.id, etiquetas: l.etiquetas ?? [], version: l.versiones?.at(-1) ?? null, usos: rev.usos?.[l.id] ?? 0 });
      }
    }
    return out;
  }
  async function registrarUso(usuario, cuerpo) {
    if (usuario.rol !== 'alumno') throw new ErrorApi(403, 'prohibido', 'Solo alumnos registran usos.');
    const autor = await buscarUsuario(seguro(cuerpo?.autor_id));
    if (!autor || autor.grupo !== usuario.grupo || autor.id === usuario.id) throw new ErrorApi(403, 'prohibido', 'Lección fuera de tu grupo.');
    const id = String(cuerpo?.leccion_id ?? '').slice(0, 60);
    return colas.run(`rev:${autor.id}`, async () => {
      const r = await leerRevLecciones(autor.id);
      r.lectores = r.lectores ?? {}; // se guarda solo para no contar dos veces; nunca se devuelve al autor
      const marca = huella([usuario.id, id]).slice(0, 16);
      if (!(r.lectores[marca])) { r.lectores[marca] = 1; r.usos[id] = (r.usos[id] ?? 0) + 1; await escribirJSON(archRevLecciones(autor.id), r); }
      return { ok: true, usos: r.usos[id] };
    });
  }

  // ------------------------------------------------------------------ enrutador
  /** Atiende /api/... Devuelve true si la ruta era de esta API. */
  async function atender(req, res, url, leerCuerpo, enviarJSON) {
    const p = url.pathname;
    const rutas = ['/api/sesion', '/api/contexto', '/api/guardado', '/api/avance', '/api/cuestionario', '/api/telemetry', '/api/entregas', '/api/estado-proyecto', '/api/alumnos', '/api/lecciones'];
    if (!rutas.some((r) => p === r || p.startsWith(r + '/'))) return false;
    const cabeceras = {};
    try {
      // Inicio y cierre de sesión de demostración: el servidor solo acepta cuentas de su tabla.
      if (p === '/api/sesion' && req.method === 'POST') {
        const cuerpo = JSON.parse((await leerCuerpo()) || '{}');
        const u = await buscarUsuario(seguro(cuerpo.usuario_id));
        if (!u) throw new ErrorApi(401, 'credenciales', 'Usuario de demostración desconocido.');
        const t = crearSesion(u.id);
        cabeceras['Set-Cookie'] = cookieSesion(t, Math.round(ttlSesionMs / 1000));
        return enviarJSON(200, { ok: true, usuario: publico(u) }, cabeceras), true;
      }
      if (p === '/api/sesion' && req.method === 'DELETE') {
        const token = leerCookie(req, 'nx_sesion'); if (token) sesiones.delete(token);
        cabeceras['Set-Cookie'] = cookieSesion('', 0);
        return enviarJSON(200, { ok: true }, cabeceras), true;
      }
      const pedidoProyecto = url.searchParams.get('proyecto');
      if (pedidoProyecto && !PROYECTOS_DISPONIBLES.includes(pedidoProyecto)) throw new ErrorApi(404, 'proyecto_inexistente', `El proyecto «${pedidoProyecto}» no existe o no está disponible.`);
      const { usuario, setCookie } = await sesion(req);
      if (setCookie) cabeceras['Set-Cookie'] = setCookie;
      const ok = (codigo, cuerpo) => { enviarJSON(codigo, cuerpo, cabeceras); return true; };
      const alumnoPedido = url.searchParams.get('alumno');

      if (p === '/api/sesion' && req.method === 'GET') return ok(200, { ok: true, usuario: publico(usuario) });
      if (p === '/api/contexto' && req.method === 'GET') {
        let alumnoConsultado = null;
        if (usuario.rol === 'docente' && alumnoPedido) alumnoConsultado = publico((await duenoLectura(usuario, alumnoPedido)).dueno);
        else if (usuario.rol === 'alumno' && alumnoPedido && seguro(alumnoPedido) !== usuario.id) throw new ErrorApi(403, 'prohibido', 'No puedes consultar el trabajo de otro alumno.');
        return ok(200, {
          ok: true, proyecto_id: PROYECTO_ID, proyectoSteamId: PROYECTO_STEAM_ID, usuario: publico(usuario), alumnoConsultado,
          soloLectura: usuario.rol !== 'alumno', urls: { catalogo: '/catalogo.html', panel: usuario.rol === 'alumno' ? '/catalogo.html#panel' : '/catalogo.html#docente', salir: '/sesion.html', acceso: '/sesion.html', base: './' }
        });
      }
      if (p === '/api/alumnos' && req.method === 'GET') {
        if (usuario.rol === 'alumno') throw new ErrorApi(403, 'prohibido', 'Solo docentes o administradores.');
        const lista = (await usuarios()).filter((u) => u.rol === 'alumno' && (usuario.rol === 'administrador' || (usuario.grupos ?? []).includes(u.grupo)));
        return ok(200, { ok: true, alumnos: await Promise.all(lista.map(async (a) => ({ ...publico(a), ...(await estadoProyecto(a.id)) }))) });
      }
      if (p === '/api/guardado' && req.method === 'GET') {
        const { dueno, soloLectura } = await duenoLectura(usuario, alumnoPedido);
        const t = await leerTrabajo(dueno.id);
        return ok(200, { ok: true, proyecto_id: PROYECTO_ID, usuario_id: dueno.id, nombre: dueno.nombre, soloLectura, revision: t?.revision ?? 0, ts_servidor: t?.ts_servidor ?? null, snapshot: t?.snapshot ?? null });
      }
      if (p === '/api/guardado' && req.method === 'POST') return ok(200, { ...(await guardarTrabajo(usuario, JSON.parse(await leerCuerpo()))), proyecto_id: PROYECTO_ID });
      if (p === '/api/avance' && req.method === 'GET') {
        const { dueno } = await duenoLectura(usuario, alumnoPedido);
        return ok(200, { ...avanceInicial(), ...(await leerJSON(archAvance(dueno.id), {})), proyecto_id: PROYECTO_ID });
      }
      if ((p === '/api/avance' || p === '/api/cuestionario') && req.method === 'POST') return ok(200, await actualizarAvance(usuario, JSON.parse(await leerCuerpo())));
      if (p === '/api/telemetry' && req.method === 'POST') return ok(200, await recibirTelemetria(usuario, await leerCuerpo()));
      if (p === '/api/estado-proyecto' && req.method === 'GET') {
        const { dueno } = await duenoLectura(usuario, alumnoPedido);
        return ok(200, { ok: true, ...(await estadoProyecto(dueno.id)) });
      }
      if (p === '/api/lecciones/revisiones' && req.method === 'GET') {
        const { dueno } = await duenoLectura(usuario, alumnoPedido);
        const { revisiones, usos } = await leerRevLecciones(dueno.id);
        return ok(200, { ok: true, revisiones, usos });
      }
      if (p === '/api/lecciones/revisiones' && req.method === 'POST') return ok(200, await revisarLeccion(usuario, alumnoPedido, JSON.parse(await leerCuerpo())));
      if (p === '/api/lecciones/grupo' && req.method === 'GET') return ok(200, { ok: true, lecciones: await leccionesGrupo(usuario) });
      if (p === '/api/lecciones/uso' && req.method === 'POST') return ok(200, await registrarUso(usuario, JSON.parse(await leerCuerpo())));
      if (p === '/api/entregas' && req.method === 'GET') {
        const { dueno } = await duenoLectura(usuario, alumnoPedido);
        return ok(200, { ok: true, entregas: await leerEntregas(dueno.id) });
      }
      if (p === '/api/entregas' && req.method === 'POST') return ok(200, await crearEntrega(usuario, JSON.parse(await leerCuerpo())));
      const m = p.match(/^\/api\/entregas\/([0-9a-f-]{36})\/(revision|diseno)$/);
      if (m && m[2] === 'revision' && req.method === 'POST') return ok(200, await revisarEntrega(usuario, m[1], { ...JSON.parse(await leerCuerpo()), alumno: alumnoPedido }));
      if (m && m[2] === 'diseno' && req.method === 'GET') return ok(200, await disenoEntregado(usuario, m[1], alumnoPedido));
      throw new ErrorApi(405, 'metodo', 'Método no permitido');
    } catch (e) {
      if (e instanceof ErrorApi) enviarJSON(e.estado, { ok: false, error: e.codigo, mensaje: e.message, ...e.extra }, cabeceras);
      else if (e instanceof SyntaxError) enviarJSON(400, { ok: false, error: 'json_invalido', mensaje: 'Cuerpo JSON inválido' }, cabeceras);
      else if (e?.message === 'Cuerpo demasiado grande') enviarJSON(413, { ok: false, error: 'cuerpo_grande', mensaje: e.message }, cabeceras);
      else { console.error(e); enviarJSON(500, { ok: false, error: 'interno', mensaje: 'Error interno' }, cabeceras); }
      return true;
    }
  }
  const publico = (u) => u && ({ id: u.id, nombre: u.nombre, rol: u.rol, ...(u.grupo ? { grupo: u.grupo } : {}) });

  return { atender, _sesiones: sesiones, listarArchivos: (d) => readdir(dir(d)).catch(() => []) };
}
