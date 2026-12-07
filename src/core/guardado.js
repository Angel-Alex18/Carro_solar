// Persistencia del trabajo del alumno (ESP-05/06 del carro): revisiones, estado honesto y recuperación.
//
//  - El servidor (o STEAM) decide de quién es el trabajo; aquí no se envía alumno_id (SUB-03.02).
//  - «Guardado» solo significa confirmado por el servidor con una revisión (SUB-05.08, 08.09).
//  - Los cambios que aún no llegan al servidor quedan en una cola local del usuario (SUB-05.07, 05.09).
//  - Cada guardado lleva revision_base; si el servidor tiene otra más reciente → conflicto, nunca se pisa (SUB-05.10).
//  - Cambios hechos durante un envío se guardan en otra revisión al terminar (SUB-05.10).
const SLog = { info: (m, ...a) => console.info(`[${m}]`, ...a), warn: (m, ...a) => console.warn(`[${m}]`, ...a) };
import { puerto as puertoActivo } from './puerto-steam.js';
import { almacen as almacenUsuario } from './almacen-usuario.js';

export const PROYECTO_ID_DEFECTO = 'carro-solar';
export const CLAVE_PENDIENTE = 'guardado.pendiente';

export const ESTADOS_GUARDADO = Object.freeze({
  GUARDADO: 'guardado', PENDIENTE: 'pendiente', GUARDANDO: 'guardando', LOCAL: 'local',
  CONFLICTO: 'conflicto', SESION: 'sesion_vencida', SOLO_LECTURA: 'solo_lectura', SIN_CAMBIOS: 'sin_cambios'
});
export const TEXTO_ESTADO = Object.freeze({
  guardado: 'Guardado ✓', pendiente: 'Cambios sin guardar', guardando: 'Guardando…', local: 'Guardado solo en este equipo',
  conflicto: 'Conflicto: hay una versión más reciente', sesion_vencida: 'Sesión vencida: vuelve a iniciar sesión', solo_lectura: 'Solo lectura', sin_cambios: 'Sin cambios'
});

/**
 * Alumno que se PIDE consultar (?alumno=ID en la URL o en el hash). Es solo una petición:
 * el servidor comprueba que quien la hace sea un docente con derecho a verlo (SUB-08.01, 08.03).
 */
export function obtenerAlumnoId(loc = globalThis.location) {
  if (!loc) return null;
  try {
    const directo = new URLSearchParams(loc.search || '').get('alumno');
    if (directo && directo.trim()) return directo.trim();
    const hash = String(loc.hash || ''); const q = hash.indexOf('?');
    if (q >= 0) { const v = new URLSearchParams(hash.slice(q + 1)).get('alumno'); if (v && v.trim()) return v.trim(); }
  } catch { /* location parcial */ }
  return null;
}
/** Pista de interfaz antes de conocer el contexto. La autorización real la decide el servidor (SUB-08.01). */
export function esModoSoloLectura(loc = globalThis.location) { return Boolean(obtenerAlumnoId(loc)); }
export const esModoProfesor = esModoSoloLectura;

/** Clave local de la cola de guardado: ya va dentro del almacén del usuario (nautilus.<proyecto>.u.<usuario>.). */
export function claveGuardadoLocal() { return CLAVE_PENDIENTE; }

/** Envuelve el estado del carro (src/core/estado-carro.js) con metadatos de guardado. No incluye identidad. */
export function normalizarSnapshot(raw, { proyecto_id = PROYECTO_ID_DEFECTO, origen = 'autoguardado' } = {}) {
  const base = raw && typeof raw === 'object' && !Array.isArray(raw) ? { ...raw } : {};
  delete base.alumno_id; delete base.usuario_id;
  return { ...base, proyecto_id: String(proyecto_id || PROYECTO_ID_DEFECTO), origen, ts: typeof base.ts === 'string' ? base.ts : new Date().toISOString() };
}

/** Huella del contenido que importa (configuración, montaje, resultados y aprendizaje; sin marcas de tiempo). */
export function huellaSnapshot(snap) {
  if (!snap || typeof snap !== 'object') return '';
  const { ts, origen, proyecto_id, guardadoEn, ...resto } = snap;
  return JSON.stringify(resto);
}

function leerPendiente(storage) {
  try { const raw = storage?.getItem(CLAVE_PENDIENTE); return raw ? JSON.parse(raw) : null; } catch { return null; }
}
function escribirPendiente(storage, snapshot, revisionBase) {
  try { storage?.setItem(CLAVE_PENDIENTE, JSON.stringify({ snapshot, revision_base: revisionBase, ts: new Date().toISOString() })); return true; }
  catch (e) { SLog.warn('Guardado', 'No se pudo escribir la cola local', e?.message); return false; }
}
function borrarPendiente(storage, huella) {
  try {
    const p = leerPendiente(storage);
    if (!p || huella === undefined || huellaSnapshot(p.snapshot) === huella) storage?.removeItem(CLAVE_PENDIENTE);
  } catch { /* ignorar */ }
}

/**
 * Guarda una instantánea: primero en la cola local del usuario y luego en el servidor.
 * @returns {{ ok, local, remoto, revision?, ts_servidor?, conflicto?, revisionServidor?, sesionVencida?, bloqueado?, snapshot }}
 *          `ok` es true SOLO si el servidor confirmó (SUB-08.09).
 */
export async function guardar(snapshotRaw, {
  proyecto_id = PROYECTO_ID_DEFECTO, revisionBase = null, soloLectura = false, origen = 'manual',
  storage = almacenUsuario(), puertoImpl = puertoActivo()
} = {}) {
  if (soloLectura) {
    SLog.warn('Guardado', 'Guardado bloqueado: sesión de solo lectura');
    return { ok: false, bloqueado: true, razon: 'modo_solo_lectura', proyecto_id };
  }
  const snapshot = normalizarSnapshot(snapshotRaw, { proyecto_id, origen });
  const local = escribirPendiente(storage, snapshot, revisionBase);
  try {
    const r = await puertoImpl.guardarTrabajo(snapshot, { revisionBase, origen });
    borrarPendiente(storage, huellaSnapshot(snapshot));
    return { ok: true, local, remoto: true, revision: r?.revision ?? null, ts_servidor: r?.ts_servidor ?? null, sinCambios: Boolean(r?.sinCambios), proyecto_id, snapshot };
  } catch (e) {
    if (e?.estado === 409) return { ok: false, local, remoto: false, conflicto: true, revisionServidor: e.cuerpo?.revision ?? null, proyecto_id, snapshot };
    if (e?.estado === 401) return { ok: false, local, remoto: false, sesionVencida: true, proyecto_id, snapshot };
    if (e?.estado === 422 || e?.estado === 413) return { ok: false, local, remoto: false, rechazado: true, detalles: e.cuerpo?.detalles ?? [e.message], proyecto_id, snapshot };
    SLog.warn('Guardado', 'Servidor no disponible: el cambio queda en este equipo', e?.message);
    return { ok: false, local, remoto: false, sinConexion: true, proyecto_id, snapshot };
  }
}

/**
 * Último intento al cerrar la pestaña (SUB-06.08): deja la cola local y la envía con sendBeacon (lleva la cookie).
 */
export function enviarBeaconSnapshot(obtenerSnapshotOrData, {
  proyecto_id = PROYECTO_ID_DEFECTO, revisionBase = null, endpoint = 'api/guardado', soloLectura = false,
  navigatorImpl = globalThis.navigator, storage = almacenUsuario(), puertoImpl = puertoActivo()
} = {}) {
  if (soloLectura) return false;
  let raw;
  try { raw = typeof obtenerSnapshotOrData === 'function' ? obtenerSnapshotOrData() : obtenerSnapshotOrData; }
  catch (e) { SLog.warn('Guardado', 'Error al obtener snapshot para sendBeacon', e?.message); return false; }
  if (!raw || typeof raw !== 'object') return false;
  const snapshot = normalizarSnapshot(raw, { proyecto_id, origen: 'cierre' });
  const guardadoLocal = escribirPendiente(storage, snapshot, revisionBase);
  const payload = JSON.stringify({ snapshot, revision_base: revisionBase, origen: 'cierre' });
  try {
    if (puertoImpl?.tipo !== 'plataforma' && typeof navigatorImpl?.sendBeacon === 'function') {
      const body = typeof Blob === 'function' ? new Blob([payload], { type: 'application/json' }) : payload;
      if (navigatorImpl.sendBeacon(endpoint, body)) return true;
    }
  } catch (e) { SLog.warn('Guardado', 'Fallo en sendBeacon; usando keepalive', e?.message); }
  try { void puertoImpl.guardarTrabajo(snapshot, { revisionBase, origen: 'cierre', keepalive: true }).catch(() => {}); return true; }
  catch { return guardadoLocal; }
}

/**
 * Carga el trabajo. Para el propio alumno compara con su cola local (SUB-06.01); para un docente solo lee.
 * @returns {{ ok, origen, snapshot, revision, ts_servidor, soloLectura, nombre, usuario_id, sinTrabajo, pendienteLocal?, conflictoLocal?, sinConexion? }}
 */
export async function cargar({
  proyecto_id = PROYECTO_ID_DEFECTO, alumno_id = null, storage = almacenUsuario(), puertoImpl = puertoActivo()
} = {}) {
  const pid = String(proyecto_id || PROYECTO_ID_DEFECTO);
  const pendiente = alumno_id ? null : leerPendiente(storage);
  try {
    const r = await puertoImpl.cargarTrabajo(alumno_id || undefined);
    const remoto = r?.snapshot ? normalizarSnapshot(r.snapshot, { proyecto_id: pid, origen: 'servidor' }) : null;
    const salida = {
      ok: true, origen: 'servidor', proyecto_id: pid, snapshot: remoto, revision: r?.revision ?? 0, ts_servidor: r?.ts_servidor ?? null,
      soloLectura: Boolean(r?.soloLectura), nombre: r?.nombre ?? null, usuario_id: r?.usuario_id ?? null, sinTrabajo: !remoto
    };
    if (pendiente?.snapshot && huellaSnapshot(pendiente.snapshot) !== huellaSnapshot(remoto)) {
      const base = pendiente.revision_base ?? 0;
      if (base === salida.revision) salida.pendienteLocal = pendiente; // cambios locales sobre la revisión vigente: se pueden enviar
      else salida.conflictoLocal = pendiente; // copia local sobre una base antigua: nunca se envía sola (SUB-05.10)
    } else if (pendiente) borrarPendiente(storage);
    return salida;
  } catch (e) {
    if (e?.estado === 401) return { ok: false, origen: 'ninguno', sesionVencida: true, proyecto_id: pid, snapshot: pendiente?.snapshot ?? null, pendienteLocal: pendiente ?? undefined };
    if (e?.estado === 403 || e?.estado === 404) return { ok: false, origen: 'ninguno', prohibido: true, mensaje: e.message, proyecto_id: pid, snapshot: null };
    SLog.warn('Guardado', 'Servidor no disponible al cargar', e?.message);
    if (pendiente?.snapshot) return { ok: true, origen: 'local', sinConexion: true, proyecto_id: pid, snapshot: pendiente.snapshot, revision: pendiente.revision_base ?? 0, pendienteLocal: pendiente };
    return { ok: false, origen: 'ninguno', sinConexion: true, proyecto_id: pid, snapshot: null };
  }
}

/**
 * Autoguardado con estados visibles (SUB-05.05–05.09).
 * @param {() => object} obtenerSnapshot
 * @param {{ proyecto_id?, revisionInicial?, soloLectura?, intervaloMs?, debounceMs?, bus?, windowImpl?, storage?, puertoImpl?, navigatorImpl?, alCambiarEstado? }} opciones
 */
export function iniciarAutoguardado(obtenerSnapshot, opciones = {}) {
  if (typeof obtenerSnapshot !== 'function') throw new TypeError('iniciarAutoguardado requiere una función obtenerSnapshot()');
  const proyecto_id = String(opciones.proyecto_id || PROYECTO_ID_DEFECTO);
  const soloLectura = Boolean(opciones.soloLectura);
  const intervaloMs = Math.max(1000, Number(opciones.intervaloMs) || 15000);
  const debounceMs = Math.max(100, Number(opciones.debounceMs) || 1000);
  const storage = opciones.storage ?? almacenUsuario();
  const puertoImpl = opciones.puertoImpl ?? puertoActivo();
  const navigatorImpl = opciones.navigatorImpl ?? globalThis.navigator;
  const win = opciones.windowImpl ?? globalThis;
  const bus = opciones.bus ?? null;
  let estado = soloLectura ? ESTADOS_GUARDADO.SOLO_LECTURA : ESTADOS_GUARDADO.GUARDADO;
  let revision = Number(opciones.revisionInicial) || 0;
  let tsServidor = opciones.tsInicial ?? null;
  let ultimaHuella = opciones.huellaInicial ?? null;
  const fijar = (e, extra = {}) => {
    estado = e;
    const info = { estado: e, texto: TEXTO_ESTADO[e] ?? e, revision, ts_servidor: tsServidor, ...extra };
    try { opciones.alCambiarEstado?.(info); } catch { /* UI opcional */ }
    try { bus?.emit?.('guardado:estado', info); } catch { /* ignorar */ }
  };

  if (soloLectura) {
    SLog.info('Guardado', 'Sesión de solo lectura: autoguardado desactivado.');
    fijar(ESTADOS_GUARDADO.SOLO_LECTURA);
    return {
      activo: false, soloLectura: true, proyecto_id,
      guardarAhora: async () => ({ ok: false, bloqueado: true, razon: 'modo_solo_lectura', proyecto_id }),
      notificarCambio: () => {}, enviarBeacon: () => false, detener: () => {}, estado: () => estado, revision: () => revision,
      resolverConflicto: async () => ({ ok: false }), reintentar: async () => ({ ok: false })
    };
  }

  let enCurso = null; let sucio = false; let bloqueado = false;
  let timerIntervalo = null; let timerDebounce = null; let beaconReciente = 0;

  async function ejecutar(forzar, origen) {
    let raw;
    try { raw = obtenerSnapshot(); } catch (e) { SLog.warn('Guardado', 'No se pudo obtener snapshot', e?.message); return { ok: false, proyecto_id }; }
    const snap = normalizarSnapshot(raw, { proyecto_id, origen });
    const h = huellaSnapshot(snap);
    if (!forzar && h === ultimaHuella && estado === ESTADOS_GUARDADO.GUARDADO) return { ok: true, sinCambios: true, revision, proyecto_id, snapshot: snap };
    fijar(ESTADOS_GUARDADO.GUARDANDO);
    const r = await guardar(snap, { proyecto_id, revisionBase: revision, origen, storage, puertoImpl });
    if (r.ok) { revision = r.revision ?? revision; tsServidor = r.ts_servidor ?? tsServidor; ultimaHuella = h; fijar(sucio ? ESTADOS_GUARDADO.PENDIENTE : ESTADOS_GUARDADO.GUARDADO); }
    else if (r.conflicto) { bloqueado = true; fijar(ESTADOS_GUARDADO.CONFLICTO, { revisionServidor: r.revisionServidor }); }
    else if (r.sesionVencida) { bloqueado = true; fijar(ESTADOS_GUARDADO.SESION); }
    else if (r.rechazado) fijar(ESTADOS_GUARDADO.LOCAL, { detalles: r.detalles });
    else fijar(ESTADOS_GUARDADO.LOCAL);
    return r;
  }

  /** Guarda ahora. Si ya hay un envío en curso, encola otro al terminar (SUB-05.10). */
  async function guardarAhora(forzar = false, origen = 'autoguardado') {
    if (bloqueado && origen !== 'resolver') return { ok: false, bloqueado: true, estado, proyecto_id };
    if (enCurso) { sucio = true; return enCurso; }
    sucio = false;
    enCurso = ejecutar(forzar, origen);
    try { return await enCurso; }
    finally {
      enCurso = null;
      if (sucio && !bloqueado) { sucio = false; void guardarAhora(false, 'cambio-durante-envio'); }
    }
  }

  function notificarCambio() {
    if (bloqueado) return;
    if (estado !== ESTADOS_GUARDADO.GUARDANDO) fijar(ESTADOS_GUARDADO.PENDIENTE);
    else sucio = true;
    if (timerDebounce) clearTimeout(timerDebounce);
    timerDebounce = setTimeout(() => { timerDebounce = null; void guardarAhora(false, 'cambio'); }, debounceMs);
  }

  /** «Usar la versión del servidor» (el llamador recarga) o «Conservar la mía» (crea una revisión nueva encima). */
  async function resolverConflicto(eleccion, revisionServidor) {
    if (eleccion === 'servidor') { borrarPendiente(storage); bloqueado = false; revision = Number(revisionServidor) || revision; ultimaHuella = null; fijar(ESTADOS_GUARDADO.GUARDADO); return { ok: true, recargar: true }; }
    if (eleccion === 'mio') { revision = Number(revisionServidor) || revision; bloqueado = false; return guardarAhora(true, 'resolver'); }
    return { ok: false };
  }
  /** Tras volver a iniciar sesión con la MISMA cuenta, reenvía lo pendiente (SUB-03.06, 03.10). */
  async function reintentar() { bloqueado = false; return guardarAhora(true, 'reintento'); }

  function ejecutarBeaconCierre() {
    const ahora = Date.now();
    if (ahora - beaconReciente < 250) return true;
    beaconReciente = ahora;
    if (timerDebounce) { clearTimeout(timerDebounce); timerDebounce = null; }
    if (bloqueado || (estado === ESTADOS_GUARDADO.GUARDADO && !sucio)) return true; // nada que enviar
    return enviarBeaconSnapshot(obtenerSnapshot, { proyecto_id, revisionBase: revision, navigatorImpl, storage, puertoImpl });
  }

  const onPageHide = () => { ejecutarBeaconCierre(); };
  const onVisibility = () => { const d = win?.document ?? globalThis.document; if (d?.visibilityState === 'hidden') ejecutarBeaconCierre(); };
  const onOnline = () => { if (estado === ESTADOS_GUARDADO.LOCAL || estado === ESTADOS_GUARDADO.PENDIENTE) void guardarAhora(true, 'reconexion'); };
  if (typeof win?.addEventListener === 'function') {
    win.addEventListener('pagehide', onPageHide);
    win.addEventListener('beforeunload', onPageHide);
    win.addEventListener('visibilitychange', onVisibility);
    win.addEventListener('online', onOnline);
  }
  const offBus = [];
  if (bus && typeof bus.on === 'function') for (const ev of ['objeto_colocado', 'object_colocado', 'diseno_cambiado']) offBus.push(bus.on(ev, () => notificarCambio()));

  timerIntervalo = setInterval(() => { if (!bloqueado) void guardarAhora(false, 'intervalo'); }, intervaloMs); // la huella evita revisiones idénticas
  if (typeof timerIntervalo?.unref === 'function') timerIntervalo.unref();
  SLog.info('Guardado', `Autoguardado iniciado (${proyecto_id}, revisión ${revision})`);
  fijar(estado);

  return {
    activo: true, soloLectura: false, proyecto_id,
    guardarAhora, notificarCambio, resolverConflicto, reintentar,
    enviarBeacon: ejecutarBeaconCierre,
    estado: () => estado, revision: () => revision, tsServidor: () => tsServidor,
    hayPendientes: () => estado !== ESTADOS_GUARDADO.GUARDADO || sucio || Boolean(timerDebounce),
    detener() {
      if (timerIntervalo) { clearInterval(timerIntervalo); timerIntervalo = null; }
      if (timerDebounce) { clearTimeout(timerDebounce); timerDebounce = null; }
      if (typeof win?.removeEventListener === 'function') {
        win.removeEventListener('pagehide', onPageHide); win.removeEventListener('beforeunload', onPageHide);
        win.removeEventListener('visibilitychange', onVisibility); win.removeEventListener('online', onOnline);
      }
      while (offBus.length) { const off = offBus.pop(); if (typeof off === 'function') off(); }
    }
  };
}
