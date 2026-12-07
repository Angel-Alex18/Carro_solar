// Importación y exportación del trabajo (área 7: SUB-07.01–07.10).
import { validarEstado, migrarDesdeV4, MAX_BYTES_ESTADO, RANGOS } from './estado-carro.js';
import { especificaciones } from './vehiculo.js';
import { PIEZAS_DATA } from './catalogo-piezas.js';

export const MAX_BYTES_ARCHIVO = 512 * 1024;
export const FORMATO_EXPORTACION = 'carro-solar/exportacion';
export const VERSION_MODELO = 'sim-physics 2.0 (LFP, pasos fijos 1/120 s)';

/** Comprueba el tamaño ANTES de leer el contenido (SUB-07.04). */
export function tamanoAceptable(bytes, max = MAX_BYTES_ARCHIVO) {
  return Number.isFinite(bytes) && bytes > 0 && bytes <= max;
}

/**
 * Analiza el texto de un archivo importado sin tocar el estado actual (SUB-07.01–07.03, 07.05, 07.06).
 * Acepta la exportación v1 y, con migración, el formato local v4.0.
 * @returns {{ ok, errores, estado, resumen, migrado }}
 */
export function analizarImportacion(texto) {
  if (typeof texto !== 'string') return { ok: false, errores: ['Archivo vacío o ilegible.'] };
  if (new TextEncoder().encode(texto).length > MAX_BYTES_ARCHIVO) return { ok: false, errores: [`El archivo supera ${MAX_BYTES_ARCHIVO / 1024} KB.`] };
  let datos;
  try { datos = JSON.parse(texto); } catch { return { ok: false, errores: ['El archivo no es JSON válido.'] }; }
  let r; let migrado = false;
  if (datos?.formato === FORMATO_EXPORTACION) r = validarEstado(datos.estado, { maxBytes: MAX_BYTES_ESTADO });
  else if (datos?.esquema) r = validarEstado(datos);
  else if (datos?.armado) { r = migrarDesdeV4(datos); migrado = true; }
  else return { ok: false, errores: ['El archivo no es un trabajo del carro solar.'] };
  if (!r.ok) return { ok: false, errores: r.errores };
  return { ok: true, errores: [], estado: r.estado, migrado, resumen: resumenEstado(r.estado) };
}

/** Vista previa antes de reemplazar el trabajo (SUB-07.05). */
export function resumenEstado(estado) {
  const montadas = estado.montaje.piezas.filter((p) => p.estado === 'montada').map((p) => p.id);
  const spec = especificaciones(montadas, estado.configuracion.carroceria);
  return {
    piezasMontadas: montadas.length, piezasDesprendidas: estado.montaje.piezas.filter((p) => p.estado === 'desprendida').length, totalPiezas: PIEZAS_DATA.length,
    relacion: estado.configuracion.transmision.relacion, regenPct: Math.round(estado.configuracion.bms.regen * 100), concepto: estado.configuracion.carroceria.concepto,
    masaKg: spec.masaKg, cdA: +spec.cdA.toFixed(4), fasesCompletadas: Object.entries(estado.aprendizaje.fases).filter(([, f]) => f.completada).map(([k]) => k),
    experimentos: estado.aprendizaje.experimentos.length, entradasBitacora: estado.aprendizaje.bitacora.length
  };
}

/** Exportación JSON separada en configuración, resultados y evidencia educativa (SUB-07.08). */
export function exportarJson(estado, { usuario = null } = {}) {
  return JSON.stringify({
    formato: FORMATO_EXPORTACION, version: 1, exportado: new Date().toISOString(), version_modelo: VERSION_MODELO, usuario,
    secciones: { configuracion: 'estado.configuracion + estado.montaje', resultados: 'estado.resultados', evidencia: 'estado.aprendizaje' },
    estado
  }, null, 2);
}

/**
 * Celda CSV segura (SUB-07.10): comillas escapadas y neutralización de fórmulas en hojas de cálculo
 * (= + - @ tabulador y retorno al inicio → se antepone un apóstrofo).
 */
export function celdaCsv(valor) {
  if (valor === null || valor === undefined) return '';
  if (typeof valor === 'number') return Number.isFinite(valor) ? String(valor) : '';
  let s = String(valor);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

/** CSV con unidades y versión del modelo (SUB-07.09), en secciones (SUB-07.08). */
export function exportarCsv(estado, { sep = ';' } = {}) {
  const fila = (...c) => c.map(celdaCsv).join(sep);
  const out = [fila('Sección', 'Campo', 'Valor', 'Unidad')];
  out.push(fila('meta', 'version_modelo', VERSION_MODELO, ''), fila('meta', 'esquema', `${estado.esquema} v${estado.version}`, ''), fila('meta', 'exportado', new Date().toISOString(), ''));
  for (const [ruta, [, , , unidad]] of Object.entries(RANGOS)) { const [g, k] = ruta.split('.'); out.push(fila('configuracion', ruta, estado.configuracion[g][k], unidad)); }
  out.push(fila('configuracion', 'carroceria.concepto', estado.configuracion.carroceria.concepto, ''), fila('configuracion', 'carroceria.color', estado.configuracion.carroceria.color, ''));
  for (const p of estado.montaje.piezas) { const d = PIEZAS_DATA.find((x) => x.id === p.id); out.push(fila('montaje', `${String(p.id).padStart(2, '0')} ${d?.nombre ?? ''}`, p.estado, `${d?.masa ?? ''} kg`)); }
  const u = estado.resultados.ultimaConduccion;
  if (u) for (const [k, v] of Object.entries(u)) if (typeof v !== 'object') out.push(fila('resultados', k, v, UNIDADES_RESULTADOS[k] ?? ''));
  for (const x of estado.aprendizaje.experimentos) out.push(fila('evidencia', `experimento ${x.id} (${x.tipo})`, x.resumen ?? '', ''));
  return '﻿' + out.join('\r\n');
}
export const UNIDADES_RESULTADOS = Object.freeze({ distanciaM: 'm', tiempoS: 's', velocidadMaxKmh: 'km/h', socFinalPct: '%', energiaSolarWh: 'Wh', energiaTraccionWh: 'Wh', energiaRegeneradaWh: 'Wh', porcentajeRecuperado: '%', choques: '1', integridadPct: '%' });
