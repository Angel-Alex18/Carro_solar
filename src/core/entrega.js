// Lógica pura de la entrega del carro (área 10). Sin DOM: se prueba con node:test.

export const PREGUNTAS_ENTREGA = Object.freeze([
  { id: 'decision', pregunta: '¿Qué decisión de configuración (transmisión, BMS, regeneración o carrocería) fue la más importante y por qué?' },
  { id: 'prediccion', pregunta: '¿En qué se diferenció tu predicción del resultado medido en pista y a qué lo atribuyes?' }
]);
export const MIN_RESPUESTA = 20;

export function nuevaClave() {
  try { if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID(); } catch { /* sin crypto */ }
  return `ent-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

/** Resultados adjuntables: experimentos registrados (configuración + predicción + resultado), más recientes primero. */
export function resultadosDisponibles({ experimentos = [] } = {}) {
  return experimentos.map((x) => ({ id: x.id, tipo: 'experimento', escenarioId: x.escenario ?? x.tipo ?? 'pista', ts: x.ts,
    dictamen: x.resumen ?? '', configuracion: x.configuracion ?? null })).sort((a, b) => String(b.ts).localeCompare(String(a.ts)));
}
/** Predicciones registradas en los experimentos. */
export const prediccionesDisponibles = (experimentos = []) => experimentos.filter((e) => e.prediccion).map((e) => ({ id: e.id, titulo: e.tipo, resultado: `predicho ${JSON.stringify(e.prediccion)} · medido ${JSON.stringify(e.resultado ?? {})}`, ts: e.ts }));

/**
 * Valida y arma el cuerpo de la entrega (SUB-10.04, 10.05). Devuelve { ok, errores, cuerpo }.
 */
export function prepararEntrega({ clave, revision, seleccion = [], disponibles = [], predicciones = [], respuestas = {} }) {
  const errores = [];
  const elegidos = disponibles.filter((r) => seleccion.includes(r.id));
  if (!elegidos.length) errores.push('Elige al menos un resultado para adjuntar.');
  const explicaciones = PREGUNTAS_ENTREGA.map((p) => ({ pregunta: p.pregunta, respuesta: String(respuestas[p.id] ?? '').trim() }));
  for (const [i, e] of explicaciones.entries()) if (e.respuesta.length < MIN_RESPUESTA) errores.push(`Responde la pregunta ${i + 1} con al menos ${MIN_RESPUESTA} caracteres.`);
  if (!clave || String(clave).length < 16) errores.push('Falta la clave de la entrega.');
  return {
    ok: errores.length === 0, errores,
    cuerpo: {
      clave_idempotencia: clave, revision,
      resultados: elegidos.map((r) => ({ expedicion_id: r.id, escenarioId: r.escenarioId, dictamen: r.dictamen, ts: r.ts, detalle: { tipo: r.tipo, configuracion: r.configuracion } })), // SUB-10.04: configuración usada
      predicciones: predicciones.map((p) => ({ id: p.id, titulo: p.titulo, resultado: p.resultado, ts: p.ts })),
      explicaciones
    }
  };
}

export const ESTADOS_ENTREGA = Object.freeze({ sin_iniciar: 'Sin iniciar', en_curso: 'En curso', entregado: 'Entregado', devuelto: 'Devuelto para corregir', calificado: 'Calificado' });
/** Texto del botón de la tarjeta del catálogo según datos reales (SUB-10.08). */
export function accionCatalogo(estado) {
  if (estado === 'sin_iniciar') return 'Comenzar';
  if (estado === 'en_curso' || estado === 'devuelto') return 'Continuar';
  return 'Ver entrega';
}
/** ¿Puede entregar ahora? Solo sin entrega previa o si la última fue devuelta (SUB-10.06). */
export const puedeEntregar = (entregas = []) => !entregas.length || entregas.at(-1).estado === 'devuelto';
