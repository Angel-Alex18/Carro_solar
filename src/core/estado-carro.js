// Contrato de estado del carro solar (área 4: SUB-04.01–04.10; área 6: SUB-06.02, 06.05–06.07; área 8: SUB-08.04, 08.05).
// Datos puros, sin Babylon. Esquema JSON: data/schemas/estado-carro-v1.schema.json.
//
//  configuracion  → lo que el alumno DECIDE (transmisión, solar, ambiente, BMS, carrocería). Se restaura siempre.
//  montaje        → estado de cada pieza por id estable: mesa | montada | desprendida, y si la montó el alumno o el botón automático.
//  resultados     → lo que MIDE la conducción (última sesión). Se conserva como evidencia; no se reaplica al vehículo.
//  aprendizaje    → fases, cuestionario, bitácora, lecciones y experimentos.
import { IDS_PIEZAS, piezaPorId } from './catalogo-piezas.js';

export const ESQUEMA = 'carro-solar/estado';
export const VERSION_ESQUEMA = 1;
export const MAX_BYTES_ESTADO = 256 * 1024;
export const ESTADOS_PIEZA = Object.freeze(['mesa', 'montada', 'desprendida']);
export const FASES = Object.freeze(['M', 'S', 'E', 'T', 'A']);
export const CONCEPTOS = Object.freeze(['bullet', 'catamaran', 'highdownforce']);

/** Rangos técnicos admitidos (SUB-08.05). [mínimo, máximo, valor por defecto, unidad] */
export const RANGOS = Object.freeze({
  'transmision.relacion': [2.0, 8.0, 4.2, ':1'],
  'solar.irradiancia': [0, 1200, 1000, 'W/m²'],
  'solar.elevacionDeg': [0, 90, 65, '°'],
  'solar.temperaturaCeldaC': [-10, 90, 35, '°C'],
  'ambiente.vientoMs': [-15, 15, 0, 'm/s'],
  'ambiente.pendienteRad': [-0.35, 0.35, 0, 'rad'],
  'ambiente.sombra': [0, 1, 1, '1'],
  'bms.vMaxCelda': [3.4, 3.65, 3.6, 'V'],
  'bms.vMinCelda': [2.5, 3.0, 2.7, 'V'],
  'bms.regen': [0, 0.9, 0.5, '1']
});

export function configuracionPorDefecto() {
  const c = { transmision: {}, solar: {}, ambiente: {}, bms: {}, carroceria: { concepto: 'catamaran', color: '#0b4f8a' } };
  for (const [ruta, [, , def]] of Object.entries(RANGOS)) { const [g, k] = ruta.split('.'); c[g][k] = def; }
  return c;
}

export function estadoInicial() {
  return {
    esquema: ESQUEMA, version: VERSION_ESQUEMA,
    configuracion: configuracionPorDefecto(),
    montaje: { piezas: IDS_PIEZAS.map((id) => ({ id, estado: 'mesa', por: null })) },
    resultados: { ultimaConduccion: null },
    aprendizaje: { faseActual: 'M', fases: Object.fromEntries(FASES.map((f, i) => [f, { desbloqueada: i === 0, completada: false }])), cuestionario: {}, bitacora: [], lecciones: [], experimentos: [] }
  };
}

const esObjeto = (v) => v && typeof v === 'object' && !Array.isArray(v);

/**
 * Valida un estado recibido (servidor, importación o almacenamiento local). Nunca modifica el original.
 * Rechaza: esquema o versión desconocidos, ids de pieza desconocidos o repetidos, números no finitos,
 * valores fuera de rango, umbrales BMS invertidos y tamaños excesivos (SUB-07.01–07.04, 08.04, 08.05).
 * @returns {{ ok: boolean, errores: string[], estado: object|null }}
 */
export function validarEstado(entrada, { maxBytes = MAX_BYTES_ESTADO } = {}) {
  const errores = [];
  if (!esObjeto(entrada)) return { ok: false, errores: ['El estado debe ser un objeto JSON.'], estado: null };
  let bytes = 0; try { bytes = new TextEncoder().encode(JSON.stringify(entrada)).length; } catch { errores.push('El estado no se puede serializar.'); }
  if (bytes > maxBytes) return { ok: false, errores: [`El estado ocupa ${bytes} bytes (máximo ${maxBytes}).`], estado: null };
  if (entrada.esquema !== ESQUEMA) errores.push(`Esquema desconocido: «${entrada.esquema ?? '—'}» (se esperaba «${ESQUEMA}»).`);
  if (entrada.version !== VERSION_ESQUEMA) errores.push(`Versión de esquema no admitida: ${entrada.version ?? '—'} (esta aplicación usa ${VERSION_ESQUEMA}).`);
  const e = estadoInicial();

  // configuración
  const cfg = esObjeto(entrada.configuracion) ? entrada.configuracion : {};
  for (const [ruta, [min, max, def, unidad]] of Object.entries(RANGOS)) {
    const [g, k] = ruta.split('.');
    const v = cfg?.[g]?.[k];
    if (v === undefined) { e.configuracion[g][k] = def; continue; }
    if (typeof v !== 'number' || !Number.isFinite(v)) { errores.push(`${ruta} debe ser un número finito.`); continue; }
    if (v < min || v > max) { errores.push(`${ruta} = ${v} ${unidad} está fuera de rango [${min}, ${max}].`); continue; }
    e.configuracion[g][k] = v;
  }
  if (e.configuracion.bms.vMinCelda >= e.configuracion.bms.vMaxCelda) errores.push('bms.vMinCelda debe ser menor que bms.vMaxCelda.');
  const car = cfg.carroceria ?? {};
  if (car.concepto !== undefined) { if (CONCEPTOS.includes(car.concepto)) e.configuracion.carroceria.concepto = car.concepto; else errores.push(`Concepto de carrocería desconocido: ${car.concepto}`); }
  if (car.color !== undefined) { if (/^#[0-9a-fA-F]{6}$/.test(car.color)) e.configuracion.carroceria.color = car.color.toLowerCase(); else errores.push('carroceria.color debe ser #rrggbb.'); }

  // montaje
  const piezas = entrada.montaje?.piezas;
  if (!Array.isArray(piezas)) errores.push('montaje.piezas debe ser una lista.');
  else {
    const vistos = new Set();
    for (const p of piezas) {
      if (!esObjeto(p) || !Number.isInteger(p.id)) { errores.push('Cada pieza necesita un id entero.'); continue; }
      if (!piezaPorId(p.id)) { errores.push(`Pieza desconocida: id ${p.id}.`); continue; }
      if (vistos.has(p.id)) { errores.push(`Pieza repetida: id ${p.id}.`); continue; }
      if (!ESTADOS_PIEZA.includes(p.estado)) { errores.push(`Estado de pieza no válido (id ${p.id}): ${p.estado}.`); continue; }
      if (p.estado === 'desprendida' && !piezaPorId(p.id).desprendible) { errores.push(`La pieza ${p.id} no puede desprenderse.`); continue; }
      vistos.add(p.id);
      const destino = e.montaje.piezas.find((x) => x.id === p.id);
      destino.estado = p.estado; destino.por = ['alumno', 'automatico'].includes(p.por) ? p.por : null;
    }
  }

  // resultados (números finitos)
  const u = entrada.resultados?.ultimaConduccion;
  if (u !== undefined && u !== null) {
    if (!esObjeto(u)) errores.push('resultados.ultimaConduccion debe ser un objeto.');
    else {
      for (const [k, v] of Object.entries(u)) if (typeof v === 'number' && !Number.isFinite(v)) errores.push(`resultados.ultimaConduccion.${k} no es finito.`);
      e.resultados.ultimaConduccion = { ...u };
    }
  }

  // aprendizaje
  const a = esObjeto(entrada.aprendizaje) ? entrada.aprendizaje : {};
  if (FASES.includes(a.faseActual)) e.aprendizaje.faseActual = a.faseActual;
  if (esObjeto(a.fases)) for (const f of FASES) if (esObjeto(a.fases[f])) e.aprendizaje.fases[f] = { desbloqueada: Boolean(a.fases[f].desbloqueada) || f === 'M', completada: Boolean(a.fases[f].completada) };
  if (esObjeto(a.cuestionario)) e.aprendizaje.cuestionario = Object.fromEntries(Object.entries(a.cuestionario).filter(([, v]) => Number.isInteger(v)).slice(0, 100));
  for (const lista of ['bitacora', 'lecciones', 'experimentos']) if (Array.isArray(a[lista])) e.aprendizaje[lista] = a[lista].slice(-200);

  return { ok: errores.length === 0, errores, estado: errores.length ? null : e };
}

/**
 * Orden determinista para reconstruir el montaje (SUB-06.02): siempre por id ascendente,
 * independientemente del orden en que llegaron los datos.
 */
export function planReconstruccion(estado) {
  return [...estado.montaje.piezas].sort((a, b) => a.id - b.id).map((p) => ({ id: p.id, estado: p.estado }));
}

/**
 * Política de recuperación (SUB-06.05–06.07), decidida y documentada:
 *  - La configuración se restaura completa y se reaplica al motor físico.
 *  - El estado de carga de la batería se REINICIA al valor de taller (88 %): el alumno vuelve a un vehículo cargado;
 *    el SoC final de la sesión anterior queda en resultados.ultimaConduccion.
 *  - La posición en pista se REINICIA al taller (el vehículo se reensambla en el elevador).
 *  - Velocidad y entradas (acelerador, freno, giro) se ponen a cero: nunca se recupera un vehículo en movimiento.
 */
export const POLITICA_RECUPERACION = Object.freeze({ socInicialPct: 88, posicion: 'taller', velocidad: 0, entradas: 'cero' });

/** Construye el estado a partir de lo que hay en pantalla (piezas, progreso STEAM, física). */
export function capturarEstado({ piezas = [], progreso = null, faseActual = 'M', cuestionario = {}, configuracion = null, ultimaConduccion = null, aprendizaje = {} }) {
  const e = estadoInicial();
  if (configuracion) e.configuracion = JSON.parse(JSON.stringify(configuracion));
  e.montaje.piezas = IDS_PIEZAS.map((id) => {
    const p = piezas.find((x) => (x.cfg?.id ?? x.id) === id);
    if (!p) return { id, estado: 'mesa', por: null };
    const estado = p.desprendida ? 'desprendida' : (p.montada ?? p.montado) ? 'montada' : 'mesa';
    return { id, estado, por: estado === 'mesa' ? null : (p.montadaPor ?? 'alumno') };
  });
  if (progreso) for (const f of FASES) if (progreso[f]) e.aprendizaje.fases[f] = { desbloqueada: Boolean(progreso[f].unlocked), completada: Boolean(progreso[f].completed) };
  e.aprendizaje.faseActual = FASES.includes(faseActual) ? faseActual : 'M';
  e.aprendizaje.cuestionario = { ...cuestionario };
  for (const k of ['bitacora', 'lecciones', 'experimentos']) if (Array.isArray(aprendizaje[k])) e.aprendizaje[k] = aprendizaje[k];
  e.resultados.ultimaConduccion = ultimaConduccion;
  return e;
}

/** Configuración del carro a partir del progreso STEAM existente (steam-manager.js). */
export function configuracionDesdeProgreso(progreso, ambiente = {}) {
  const c = configuracionPorDefecto();
  if (!progreso) return c;
  const n = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
  c.transmision.relacion = n(progreso.M?.gearRatio, c.transmision.relacion);
  c.solar.irradiancia = n(progreso.S?.irradiance, c.solar.irradiancia);
  c.solar.elevacionDeg = n(progreso.S?.angleDeg, c.solar.elevacionDeg);
  c.solar.temperaturaCeldaC = n(progreso.S?.cellTemp, c.solar.temperaturaCeldaC);
  c.bms.vMaxCelda = Math.min(3.65, n(progreso.T?.vMax, c.bms.vMaxCelda));
  c.bms.vMinCelda = Math.max(2.5, Math.min(3.0, n(progreso.T?.vMin, c.bms.vMinCelda)));
  c.bms.regen = n(progreso.T?.regenRatio, c.bms.regen);
  if (CONCEPTOS.includes(progreso.A?.concept)) c.carroceria.concepto = progreso.A.concept;
  if (/^#[0-9a-fA-F]{6}$/.test(progreso.A?.color ?? '')) c.carroceria.color = progreso.A.color.toLowerCase();
  for (const k of ['vientoMs', 'pendienteRad', 'sombra']) if (Number.isFinite(ambiente[k])) c.ambiente[k] = ambiente[k];
  return c;
}

/**
 * Migración explícita del formato local v4.0 (progress-manager.js) + progreso STEAM v3 (SUB-06.10).
 * Conserva las piezas desprendidas como «desprendida» (antes se perdían: SUB-04.06).
 */
export function migrarDesdeV4(v4, steamV3 = null) {
  if (!esObjeto(v4) || !esObjeto(v4.armado)) return { ok: false, errores: ['No es un progreso v4 del carro solar.'], estado: null };
  const e = estadoInicial();
  const lista = Array.isArray(v4.armado.piezas) ? v4.armado.piezas : [];
  const ids = new Set(v4.armado.idsMontadas ?? lista.filter((p) => p.montado).map((p) => p.id));
  e.montaje.piezas = IDS_PIEZAS.map((id) => {
    const p = lista.find((x) => x.id === id);
    const estado = p?.desprendida && piezaPorId(id).desprendible ? 'desprendida' : ids.has(id) ? 'montada' : 'mesa';
    return { id, estado, por: estado === 'mesa' ? null : 'alumno' };
  });
  const progreso = steamV3?.progress ?? v4.steam?.progress ?? null;
  e.configuracion = configuracionDesdeProgreso(progreso);
  if (progreso) for (const f of FASES) if (progreso[f]) e.aprendizaje.fases[f] = { desbloqueada: Boolean(progreso[f].unlocked) || f === 'M', completada: Boolean(progreso[f].completed) };
  const fase = steamV3?.currentPhase ?? v4.steam?.currentPhase;
  if (FASES.includes(fase)) e.aprendizaje.faseActual = fase;
  if (esObjeto(steamV3?.quizAnswers)) e.aprendizaje.cuestionario = { ...steamV3.quizAnswers };
  return validarEstado(e);
}
