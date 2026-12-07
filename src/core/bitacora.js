// Bitácora de decisiones del vehículo (área 22: SUB-22.01–22.04, 22.08). Las lecciones viven en lecciones.js.
export const TIPOS_ENTRADA = Object.freeze({ decision: 'Decisión', hipotesis: 'Hipótesis', resultado: 'Resultado', contradiccion: 'Resultado que contradice la predicción', explicacion: 'Explicación' });
export const TEMAS = Object.freeze(['energia', 'transmision', 'aerodinamica', 'control', 'montaje', 'seguridad']);
export const MIN_TEXTO = 15;

/**
 * Crea una entrada vinculada a la configuración guardada (revisión) (SUB-22.02).
 * @param {{ tipo, texto, temas?: string[], fase?: string, revision?: number, configuracion?: object, experimentoId?: string }} d
 */
export function crearEntrada(d, ahora = Date.now()) {
  const texto = String(d.texto ?? '').replace(/\s+/g, ' ').trim().slice(0, 1000);
  if (!TIPOS_ENTRADA[d.tipo]) return { ok: false, error: `Tipo desconocido: ${d.tipo}` };
  if (texto.length < MIN_TEXTO) return { ok: false, error: `Escribe al menos ${MIN_TEXTO} caracteres.` };
  const temas = [...new Set((d.temas ?? []).filter((t) => TEMAS.includes(t)))];
  return { ok: true, entrada: { id: `bit-${ahora.toString(36)}-${Math.random().toString(36).slice(2, 6)}`, ts: new Date(ahora).toISOString(), tipo: d.tipo, texto, temas, fase: d.fase ?? null, revision: Number.isInteger(d.revision) ? d.revision : null, configuracion: d.configuracion ? JSON.parse(JSON.stringify(d.configuracion)) : null, experimentoId: d.experimentoId ?? null } };
}

/** Búsqueda por tema (energía, transmisión, aerodinámica, control…) y texto (SUB-22.08). */
export function buscar(entradas, { tema = '', texto = '' } = {}) {
  const q = texto.toLowerCase();
  return entradas.filter((e) => (!tema || e.temas?.includes(tema)) && (!q || e.texto.toLowerCase().includes(q))).sort((a, b) => (a.ts < b.ts ? 1 : -1));
}

/** Una hipótesis debe registrarse ANTES del experimento que la pone a prueba (SUB-22.03). */
export const hipotesisPrevia = (entradas, experimento) => entradas.some((e) => e.tipo === 'hipotesis' && e.ts <= experimento.ts);
