// Experimentos comparables y deterministas (áreas 14–18 y 21: SUB-14.04, 15.06, 17.08–17.10, 18.08, 21.03).
// Cada experimento registra configuración, predicción y resultado, y se ejecuta con pasos fijos (1/120 s).
import { SolarVehiclePhysics } from '../../sim-physics.js';
import { especificaciones, aplicarAlMotor } from './vehiculo.js';
import { configuracionPorDefecto } from './estado-carro.js';
import { IDS_PIEZAS } from './catalogo-piezas.js';

export const PASO_S = 1 / 120;
export const OPCIONES_MOTOR = Object.freeze({ forwardAxis: 'x', wheelbase: 2.70, trackWidth: 1.56, wheelRadius: 0.28, baseCd: 0.145, baseFrontalArea: 0.42 });

/** Motor físico configurado igual que en pista (mismas opciones que app.js). */
export function crearVehiculo(configuracion = configuracionPorDefecto(), idsIntactas = IDS_PIEZAS, { socInicial = 88 } = {}) {
  const fisica = new SolarVehiclePhysics({ ...OPCIONES_MOTOR, initialSoc: socInicial });
  aplicarAlMotor(fisica, especificaciones(idsIntactas, configuracion.carroceria), configuracion);
  return fisica;
}

/**
 * Recorrido normalizado: acelera a fondo hasta `distanciaM` y frena hasta detenerse. Devuelve tiempo, velocidad máxima,
 * energía de tracción, solar, regenerada y % recuperado (denominador: energía cinética retirada por los frenos).
 */
export function recorrido(configuracion, { distanciaM = 300, freno = 0.6, idsIntactas = IDS_PIEZAS, maxS = 240 } = {}) {
  const f = crearVehiculo(configuracion, idsIntactas);
  let t = 0; let vMax = 0;
  while (f.distanceTraveled < distanciaM && t < maxS) { f.setInputs(1, 0, 0); f.update(PASO_S); t += PASO_S; vMax = Math.max(vMax, f.velocity); }
  const tLlegada = t;
  while (f.velocity > 0.02 && t < maxS + 60) { f.setInputs(0, freno, 0); f.update(PASO_S); t += PASO_S; }
  return {
    tiempoS: +tLlegada.toFixed(2), velocidadMaxKmh: +(vMax * 3.6).toFixed(1), distanciaM: +f.distanceTraveled.toFixed(1),
    energiaTraccionWh: +f.energia.traccionWh.toFixed(2), energiaSolarWh: +f.energia.solarWh.toFixed(3), energiaRegeneradaWh: +f.energia.regeneradaWh.toFixed(3),
    porcentajeRecuperado: f.porcentajeRecuperado === null ? null : +f.porcentajeRecuperado.toFixed(1), socFinalPct: +f.soc.toFixed(2)
  };
}

/** SUB-17.09: mismas condiciones, distintas relaciones de transmisión. */
export function compararRelaciones(relaciones, base = configuracionPorDefecto(), opciones = {}) {
  return relaciones.map((r) => ({ relacion: r, ...recorrido({ ...base, transmision: { relacion: r } }, opciones) }));
}

/** SUB-18.08: frenadas equivalentes (misma velocidad inicial) con distintos ajustes de regeneración. */
export function frenada(configuracion, { velocidadInicialKmh = 50, freno = 0.5 } = {}) {
  const f = crearVehiculo(configuracion); f.velocity = velocidadInicialKmh / 3.6; f.reiniciarContadoresEnergia();
  const ec0Wh = 0.5 * f.effectiveMass * f.velocity ** 2 / 3600; let t = 0;
  while (f.velocity > 0.02 && t < 120) { f.setInputs(0, freno, 0); f.update(PASO_S); t += PASO_S; }
  return { regen: configuracion.bms.regen, energiaCineticaWh: +ec0Wh.toFixed(3), regeneradaWh: +f.energia.regeneradaWh.toFixed(3), frenadoDisipadoWh: +f.energia.frenadoDisipadoWh.toFixed(3), porcentajeRecuperado: f.porcentajeRecuperado === null ? 0 : +f.porcentajeRecuperado.toFixed(1), tiempoS: +t.toFixed(2) };
}
export const compararFrenadas = (ajustes, base = configuracionPorDefecto(), op = {}) => ajustes.map((r) => frenada({ ...base, bms: { ...base.bms, regen: r } }, op));

/** SUB-15.06/15.07: potencia solar estacionaria con distintas elevaciones solares (mismo resto de condiciones). */
export function compararOrientacion(elevaciones, base = configuracionPorDefecto()) {
  return elevaciones.map((el) => { const f = crearVehiculo({ ...base, solar: { ...base.solar, elevacionDeg: el } }); return { elevacionDeg: el, potenciaW: Math.round(f.calculateSolarPower()) }; });
}

/** Punto de operación del motor sobre su curva par–velocidad (SUB-17.08). */
export function curvaParVelocidad(fisica, pasos = 24) {
  const pts = [];
  for (let i = 0; i <= pasos; i++) {
    const rpm = (fisica.maxRpm * i) / pasos; const w = Math.max(2, (rpm * 2 * Math.PI) / 60);
    pts.push({ rpm: Math.round(rpm), parNm: +Math.min(fisica.maxTorque, fisica.maxMotorPower / w).toFixed(2) });
  }
  return pts;
}

/** Velocidad teórica de la actividad M (motor al régimen máximo, sin cargas) frente a la alcanzable en pista (SUB-17.03, 17.04). */
export function velocidadTeoricaKmh(relacion, { maxRpm = 4800, radioM = 0.28 } = {}) { return ((maxRpm / relacion) * 2 * Math.PI * radioM * 60) / 1000; }
export function velocidadAlcanzableKmh(configuracion, op = {}) { return recorrido(configuracion, { distanciaM: 2000, maxS: 300, ...op }).velocidadMaxKmh; }

/** Registro de un experimento (SUB-21.03): configuración + predicción ANTES + resultado. */
export function registrarExperimento({ tipo, configuracion, prediccion = null, resultado, escenario = 'pista', revision = null }) {
  if (prediccion === null || prediccion === undefined) throw new Error('Registra tu predicción antes de ejecutar el experimento (SUB-17.10, 22.03).');
  const ts = new Date().toISOString();
  return { id: `exp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`, ts, tipo, escenario, revision, configuracion: JSON.parse(JSON.stringify(configuracion)), prediccion, resultado, resumen: resumirResultado(tipo, prediccion, resultado) };
}
function resumirResultado(tipo, pred, res) {
  if (tipo === 'velocidad-maxima' && Number.isFinite(pred?.velocidadKmh)) return `Predicción ${pred.velocidadKmh} km/h · medido ${res?.velocidadMaxKmh} km/h (${diff(pred.velocidadKmh, res?.velocidadMaxKmh)})`;
  if (tipo === 'frenada' && Number.isFinite(pred?.porcentaje)) return `Predicción ${pred.porcentaje} % recuperado · medido ${res?.porcentajeRecuperado} %`;
  return `Resultado: ${JSON.stringify(res)}`;
}
const diff = (a, b) => (Number.isFinite(a) && Number.isFinite(b) && b !== 0 ? `${a > b ? '+' : ''}${(((a - b) / b) * 100).toFixed(0)} %` : '—');
/** ¿El resultado contradice la predicción? (> 15 %) — se registra como hallazgo en la bitácora (SUB-22.04). */
export const contradice = (pred, medido, tolerancia = 0.15) => Number.isFinite(pred) && Number.isFinite(medido) && medido !== 0 && Math.abs(pred - medido) / Math.abs(medido) > tolerancia;
