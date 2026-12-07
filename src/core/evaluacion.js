// Evaluación basada en evidencia (área 21: SUB-21.05–21.10; SUB-12.10, 20.10).
//  - Sin evidencia → puntaje null («Evidencia insuficiente»), nunca «desempeño bajo» (SUB-21.10).
//  - Montar las 24 piezas (y menos con el botón automático) NO es dominio de ingeniería (SUB-12.10).
//  - Arte (estética, comunicación) lo califica el docente; el rendimiento aerodinámico se informa aparte (SUB-21.08, 21.09).
//  - Cada puntaje guarda las evidencias que lo explican (SUB-21.05).
import { IDS_PIEZAS } from './catalogo-piezas.js';

export const PESOS = Object.freeze({ M: 0.20, S: 0.20, E: 0.25, T: 0.20, A: 0.15 });
export const SIN_EVIDENCIA = 'Evidencia insuficiente';
export const NIVELES = Object.freeze([[85, 'Experto (4)'], [70, 'Autónomo (3)'], [50, 'Básico (2)'], [0, 'Inicial (1)']]);
const nivel = (p) => (p === null ? SIN_EVIDENCIA : NIVELES.find(([min]) => p >= min)[1]);

/** Precisión de una predicción: 100 si |error| ≤ 10 %, 70 si ≤ 20 %, 40 si ≤ 40 %, 10 en otro caso. */
export function puntajePrediccion(predicho, medido) {
  if (!Number.isFinite(predicho) || !Number.isFinite(medido) || medido === 0) return null;
  const e = Math.abs(predicho - medido) / Math.abs(medido);
  return e <= 0.10 ? 100 : e <= 0.20 ? 70 : e <= 0.40 ? 40 : 10;
}
const media = (xs) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null);
const VALOR = { 'velocidad-maxima': ['velocidadKmh', 'velocidadMaxKmh'], frenada: ['porcentaje', 'porcentajeRecuperado'], solar: ['potenciaW', 'potenciaW'], transmision: ['tiempoS', 'tiempoS'] };
function puntajesExperimentos(exps, tipos) {
  return exps.filter((x) => tipos.includes(x.tipo)).map((x) => { const [kp, kr] = VALOR[x.tipo] ?? []; return puntajePrediccion(x.prediccion?.[kp], x.resultado?.[kr]); }).filter((x) => x !== null);
}

/**
 * @param {{ estado, cuestionario?: {correctas: Record<fase,number>, total: Record<fase,number>}, revisionDocente?: Record<dim, number>, conduccion?: {exito:boolean} }} entrada
 */
export function evaluar({ estado, cuestionario = null, revisionDocente = {}, rubrica = null }) {
  const exps = estado.aprendizaje.experimentos ?? [];
  const explic = (estado.aprendizaje.bitacora ?? []).filter((e) => e.tipo === 'explicacion' || e.tipo === 'decision');
  const quiz = (f) => (cuestionario?.total?.[f] ? Math.round((cuestionario.correctas[f] / cuestionario.total[f]) * 100) : null);
  const combinar = (...xs) => media(xs.flat().filter((x) => x !== null && x !== undefined));
  const dims = {};
  const dim = (k, nombre, puntaje, evidencias, extra = {}) => { dims[k] = { nombre, puntaje, nivel: nivel(puntaje), estado: puntaje === null ? (extra.estado ?? 'sin_evidencia') : 'evaluado', evidencias, ...extra }; };

  const pM = puntajesExperimentos(exps, ['velocidad-maxima', 'transmision']);
  dim('M', 'Matemáticas', revisionDocente.M ?? combinar(pM, quiz('M')), { predicciones: pM.length, cuestionario: quiz('M') });
  const pS = puntajesExperimentos(exps, ['solar']);
  dim('S', 'Ciencia', revisionDocente.S ?? combinar(pS, quiz('S')), { predicciones: pS.length, cuestionario: quiz('S') });

  // E: requisitos verificables, no cantidad de piezas.
  const piezas = estado.montaje.piezas;
  const porAlumno = piezas.filter((p) => p.estado === 'montada' && p.por === 'alumno').length;
  const automaticas = piezas.filter((p) => p.estado === 'montada' && p.por === 'automatico').length;
  const completo = piezas.every((p) => p.estado === 'montada');
  const u = estado.resultados.ultimaConduccion;
  const requisitos = [
    { id: 'montaje-propio', descripcion: 'Montó las piezas él mismo (no con «Ensamblar todo»)', cumple: completo && automaticas === 0 },
    { id: 'prueba-pista', descripcion: 'Completó el recorrido de 450 m en pista sin agotar la batería', cumple: Boolean(u?.misionCompletada) },
    { id: 'justificacion', descripcion: 'Justificó por escrito al menos una decisión de diseño', cumple: explic.length > 0 }
  ];
  const hayEvidenciaE = porAlumno > 0 || Boolean(u);
  let pE = hayEvidenciaE ? Math.round((requisitos.filter((r) => r.cumple).length / requisitos.length) * 100) : null;
  if (revisionDocente.E !== undefined) pE = revisionDocente.E;
  dim('E', 'Ingeniería', pE, { piezasMontadasPorAlumno: porAlumno, piezasAutomaticas: automaticas, totalPiezas: IDS_PIEZAS.length }, { requisitos });

  const pT = puntajesExperimentos(exps, ['frenada']);
  const bms = estado.configuracion.bms;
  dim('T', 'Tecnología', revisionDocente.T ?? combinar(pT, quiz('T')), { predicciones: pT.length, bmsValido: bms.vMinCelda < bms.vMaxCelda, cuestionario: quiz('T') });

  // A: arte y comunicación visual → revisión docente. El Cd·A se informa en `aerodinamica`, no puntúa Arte.
  const justificacionA = explic.filter((e) => e.fase === 'A').length;
  dim('A', 'Arte y diseño', revisionDocente.A ?? null, { justificaciones: justificacionA }, { estado: justificacionA ? 'pendiente_revision' : 'sin_evidencia' });

  const con = Object.keys(PESOS).filter((k) => dims[k].puntaje !== null);
  const sumaPesos = con.reduce((a, k) => a + PESOS[k], 0);
  const global = con.length ? Math.round(con.reduce((a, k) => a + dims[k].puntaje * PESOS[k], 0) / sumaPesos) : null;
  return {
    ts: new Date().toISOString(), rubrica: rubrica ? { id: rubrica.id, version: rubrica.version } : null,
    puntajeGlobal: global, nivel: nivel(global), dimensiones: dims, sinEvidencia: Object.keys(PESOS).filter((k) => dims[k].puntaje === null),
    aerodinamica: { concepto: estado.configuracion.carroceria.concepto, nota: 'Rendimiento aerodinámico: dato técnico, no califica Arte.' },
    descriptivo: { piezasMontadas: piezas.filter((p) => p.estado === 'montada').length, distanciaM: u?.distanciaM ?? 0, experimentos: exps.length, nota: 'Datos de uso: no forman parte de la calificación.' }
  };
}

/** ¿Completar una fase representa evidencia del objetivo? Solo si se cumplió el criterio, no por pulsar «Validar» (SUB-20.10). */
export function faseConEvidencia(fase, { experimentos = [], explicaciones = [] }) {
  const tipos = { M: ['velocidad-maxima', 'transmision'], S: ['solar'], T: ['frenada'] }[fase];
  if (tipos) return experimentos.some((x) => tipos.includes(x.tipo) && x.prediccion);
  return explicaciones.some((e) => e.fase === fase);
}
