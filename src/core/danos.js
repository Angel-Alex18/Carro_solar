// Daños reproducibles (área 19: SUB-19.08–19.10).
// Física: un choque transmite energía proporcional a v²; las piezas desprendibles pueden soltarse y su masa y aerodinámica dejan de contar.
// Reglas del juego (no son física): la integridad en %, la explosión a 0 %, y el factor de velocidad por integridad.

/** Generador pseudoaleatorio con semilla (mulberry32): el mismo escenario produce los mismos daños. */
export function crearRng(semilla = 1) {
  let a = (Number(semilla) >>> 0) || 1;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Daño en % por un choque a velKmh (regla del juego calibrada: < 8 km/h no daña). */
export const danoPorChoque = (velKmh) => (velKmh < 8 ? 0 : Math.min(100, Math.round((velKmh - 6) * 0.95)));

/** Elige qué piezas se desprenden. Determinista con el mismo rng. */
export function elegirDesprendidas(candidatas, dano, rng) {
  const lista = [...candidatas]; const n = dano >= 35 ? 2 : dano > 0 ? 1 : 0; const out = [];
  for (let k = 0; k < n && lista.length; k++) out.push(lista.splice(Math.floor(rng() * lista.length), 1)[0]);
  return out;
}

/** Clasificación explicada a los alumnos (SUB-19.09). */
export const CONSECUENCIAS = Object.freeze([
  { efecto: 'Pieza desprendida deja de aportar masa, arrastre y función (p. ej. sin panel no hay energía solar)', tipo: 'física' },
  { efecto: 'Rueda faltante: el auto se inclina, pierde tracción y se desvía hacia ese lado', tipo: 'física (simplificada)' },
  { efecto: 'Integridad en %, explosión al llegar a 0 % y reducción de velocidad por integridad', tipo: 'regla del juego' },
  { efecto: 'Daño mínimo a 8 km/h y desprendimiento de 1 o 2 piezas según el daño', tipo: 'regla del juego' }
]);

/**
 * Qué restablece «Reparar» (SUB-19.10): integridad, piezas desprendidas (vuelven a montarse), posición y velocidad.
 * NO restablece: configuración (transmisión, BMS, carrocería), resultados ni evidencia de aprendizaje, ni el SoC.
 */
export const VARIABLES_REPARACION = Object.freeze({ restablece: ['integridad', 'piezasDesprendidas', 'posicion', 'velocidad', 'explotado'], conserva: ['configuracion', 'resultados', 'aprendizaje', 'soc'] });
export function reparar(estadoDanos) {
  return { ...estadoDanos, integridad: 100, explotado: false, desprendidas: [], posicion: 'taller', velocidad: 0 };
}
