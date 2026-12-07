// Almacenamiento del navegador separado por proyecto y cuenta (SUB-05.02, SUB-03.10).
//
//  - almacen():            datos del USUARIO en este proyecto (misiones, descubrimientos, bitácora, conceptos,
//                          expediciones, avance local, ajustes, cola de guardado pendiente).
//                          Clave: carro.<proyecto>.u.<usuario>.<nombre>
//  - almacenDispositivo(): preferencias del EQUIPO que no dependen de quién lo use (calidad gráfica, menú,
//                          HUD, teclas, sonido, clima visual, tutorial visto).
//                          Clave: carro.<proyecto>.dispositivo.<nombre>
//
// Ambos exponen la interfaz de Storage (getItem, setItem, removeItem, key, length, clear) para que los módulos
// existentes (Misiones, Descubrimientos, BitacoraAprendizaje, PuenteSteam…) funcionen sin cambios.
// Las claves antiguas sin prefijo (submarino.*, carro.*, avance_rutas) NO se migran solas: no tienen dueño.
// Se importan solo con la acción explícita «Importar trabajo anterior» (SUB-06.10) — ver clavesHeredadas().

const navegador = () => { try { return globalThis.localStorage ?? null; } catch { return null; } };
let config = { proyecto: 'carro-solar', usuario: 'sin-sesion', memoria: false };
let memoria = null;

/** Almacén en memoria (no persiste): consulta docente y pruebas sobre una copia temporal (SUB-09.09). */
export function crearMemoria() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), key: (i) => [...m.keys()][i] ?? null, get length() { return m.size; }, clear: () => m.clear() };
}
const base = () => (config.memoria ? (memoria ??= crearMemoria()) : navegador());

const limpiar = (s) => String(s ?? '').replace(/[^A-Za-z0-9_-]+/g, '-').slice(0, 60) || 'x';

/** @param {{ proyecto?, usuario?, memoria? }} c  memoria=true → nada se escribe en el navegador (modo consulta). */
export function configurarAlmacen({ proyecto, usuario, memoria: enMemoria } = {}) {
  config = { proyecto: limpiar(proyecto ?? config.proyecto), usuario: limpiar(usuario ?? config.usuario), memoria: Boolean(enMemoria ?? config.memoria) };
  if (!config.memoria) memoria = null;
  return config;
}
export const configuracionAlmacen = () => ({ ...config });

export function crearAlmacenPrefijado(prefijo, alm = base()) {
  const propias = () => {
    const out = [];
    if (!alm) return out;
    for (let i = 0; i < alm.length; i++) { const k = alm.key(i); if (k?.startsWith(prefijo)) out.push(k.slice(prefijo.length)); }
    return out;
  };
  return {
    prefijo,
    getItem(k) { try { return alm?.getItem(prefijo + k) ?? null; } catch { return null; } },
    setItem(k, v) { alm?.setItem(prefijo + k, String(v)); },
    removeItem(k) { try { alm?.removeItem(prefijo + k); } catch { /* ignorar */ } },
    key(i) { return propias()[i] ?? null; },
    get length() { return propias().length; },
    clear() { for (const k of propias()) this.removeItem(k); }
  };
}

export const prefijoUsuario = (c = config) => `carro.${c.proyecto}.u.${c.usuario}.`;
export const prefijoDispositivo = (c = config) => `carro.${c.proyecto}.dispositivo.`;
export const almacen = () => crearAlmacenPrefijado(prefijoUsuario(), base());
export const almacenDispositivo = () => crearAlmacenPrefijado(prefijoDispositivo(), navegador());

/** Datos académicos que viajan con la instantánea al servidor (SUB-05.03, 05.04, 22.01). */
export const CLAVES_APRENDIZAJE = Object.freeze({ bitacora: 'bitacora', lecciones: 'lecciones', experimentos: 'experimentos' });
export function exportarAprendizaje(alm = almacen()) {
  const out = {};
  for (const [nombre, clave] of Object.entries(CLAVES_APRENDIZAJE)) {
    const raw = alm.getItem(clave);
    if (raw == null) continue;
    try { out[nombre] = JSON.parse(raw); } catch { /* entrada corrupta: se omite */ }
  }
  return out;
}
/** Escribe en el almacén lo que vino del servidor. Devuelve las claves que no se pudieron restaurar (SUB-06.02). */
export function importarAprendizaje(datos, alm = almacen()) {
  const fallidas = [];
  if (!datos || typeof datos !== 'object') return fallidas;
  for (const [nombre, valor] of Object.entries(datos)) {
    const clave = CLAVES_APRENDIZAJE[nombre];
    if (!clave) { fallidas.push(nombre); continue; }
    try { alm.setItem(clave, JSON.stringify(valor)); } catch { fallidas.push(nombre); }
  }
  return fallidas;
}

/** Claves de la versión independiente (v3/v4, sin usuario) que pueden importarse a mano (SUB-06.10). */
export const CLAVES_HEREDADAS = Object.freeze({ montaje: ['carro_solar_assembly_progress_v4'], steam: ['carro_solar_steam_progress_v3'] });
export function clavesHeredadas(alm = navegador()) {
  const encontradas = {};
  for (const [grupo, claves] of Object.entries(CLAVES_HEREDADAS)) {
    const hay = claves.filter((k) => { try { return alm?.getItem(k) != null; } catch { return false; } });
    if (hay.length) encontradas[grupo] = hay;
  }
  return encontradas;
}
