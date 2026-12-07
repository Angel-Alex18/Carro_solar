// Especificaciones del vehículo a partir de las piezas instaladas y de la carrocería (áreas 12 y 19).
// Única función que traduce el montaje a parámetros del motor físico (SUB-11.07).
import { PIEZAS_DATA, piezaPorId, MASA_BASE_KG } from './catalogo-piezas.js';

export const CD_BASE = 0.145;
export const AF_BASE_M2 = 0.42;
export const AREA_PANELES_M2 = 4.0;
export const ID_BATERIA = 12;
export const ID_PANELES = 20;

/**
 * Conceptos de carrocería de la fase A (SUB-19.04): sus Cd·A son VALORES ASIGNADOS con fines didácticos
 * (inspirados en monoplazas del World Solar Challenge), NO resultados de un cálculo de fluidos (CFD).
 * Se aplican como factor sobre el Cd·A que resulta de las piezas, con el catamarán como referencia (factor 1).
 */
export const CONCEPTOS_CARROCERIA = Object.freeze({
  bullet: { cdA: 0.105, nombre: 'Bala (monocasco)', origen: 'valor asignado (didáctico)' },
  catamaran: { cdA: 0.119, nombre: 'Catamarán', origen: 'valor asignado (didáctico)' },
  highdownforce: { cdA: 0.145, nombre: 'Alta carga aerodinámica', origen: 'valor asignado (didáctico)' }
});
export const factorConcepto = (concepto) => (CONCEPTOS_CARROCERIA[concepto]?.cdA ?? 0.119) / CONCEPTOS_CARROCERIA.catamaran.cdA;

/**
 * @param {number[]} idsIntactas  ids de piezas montadas y no desprendidas
 * @param {{ concepto?: string, color?: string }} carroceria  el color NO cambia ningún parámetro físico (SUB-19.03)
 */
export function especificaciones(idsIntactas, carroceria = {}) {
  const ids = new Set(idsIntactas.map(Number));
  const piezas = PIEZAS_DATA.filter((p) => ids.has(p.id));
  const masaKg = piezas.reduce((a, p) => a + (p.masa || 0), MASA_BASE_KG);
  const cd = Math.max(0.09, piezas.reduce((a, p) => a + (p.deltaCd || 0), CD_BASE));
  const af = Math.max(0.3, piezas.reduce((a, p) => a + (p.deltaAf || 0), AF_BASE_M2));
  const factor = factorConcepto(carroceria.concepto);
  const bateria = ids.has(ID_BATERIA) ? piezaPorId(ID_BATERIA).capacidadBat : 0; // sin batería no hay energía (antes se suponían 5,2 kWh)
  return {
    masaKg, cd, afM2: af, cdAPiezas: cd * af, factorConcepto: factor, cdA: cd * af * factor,
    capacidadKwh: bateria, tieneBateria: bateria > 0, areaPanelesM2: ids.has(ID_PANELES) ? AREA_PANELES_M2 : 0, tienePaneles: ids.has(ID_PANELES),
    potenciaSolarPicoW: piezas.reduce((a, p) => a + (p.potenciaSolar || 0), 0)
  };
}

/** Qué cambia al instalar (signo +) o retirar (signo −) una pieza y por qué (SUB-12.05–12.07, 19.02). */
export function efectoPieza(id, idsIntactasActuales, carroceria = {}) {
  const p = piezaPorId(id); if (!p) return null;
  const sin = especificaciones(idsIntactasActuales.filter((x) => x !== id), carroceria);
  const con = especificaciones([...new Set([...idsIntactasActuales, id])], carroceria);
  const aero = p.deltaCd === 0 && p.deltaAf === 0 ? 'No cambia la aerodinámica: queda dentro de la carrocería.'
    : p.deltaCd < 0 ? `Reduce el coeficiente de arrastre (ΔCd = ${p.deltaCd}): alisa el flujo de aire${p.deltaAf ? ` aunque cambia el área frontal (ΔA = ${p.deltaAf} m²)` : ''}.`
      : `Aumenta el arrastre (ΔCd = +${p.deltaCd}${p.deltaAf ? `, ΔA = ${p.deltaAf > 0 ? '+' : ''}${p.deltaAf} m²` : ''}): añade superficie expuesta al viento.`;
  return {
    id, nombre: p.nombre, funcion: p.descripcion, material: p.material,
    deltaMasaKg: con.masaKg - sin.masaKg, deltaCapacidadKwh: con.capacidadKwh - sin.capacidadKwh, deltaCdA: +(con.cdA - sin.cdA).toFixed(5),
    deltaPotenciaSolarW: con.potenciaSolarPicoW - sin.potenciaSolarPicoW, explicacionAero: aero
  };
}

/** Comprueba Cd·A = Cd × A (SUB-19.01). */
export const coherenciaCdA = ({ cd, afM2, cdAPiezas }) => Math.abs(cd * afM2 - cdAPiezas) < 1e-9;

/** Aplica las especificaciones al motor físico (función ÚNICA de aplicación de parámetros, SUB-11.07). */
export function aplicarAlMotor(physics, spec, configuracion) {
  physics.setVehicleSpecs({ mass: spec.masaKg, capacityKwh: spec.tieneBateria ? spec.capacidadKwh : undefined, panelArea: spec.areaPanelesM2, hasSolarPanels: spec.tienePaneles });
  physics.sinBateria = !spec.tieneBateria;
  physics.clearAssembledAeroParts();
  physics.cd = spec.cd; physics.frontalArea = spec.afM2; physics.cdA = spec.cdA;
  if (configuracion) {
    physics.gearRatio = configuracion.transmision.relacion;
    physics.setSolarEnvironment(configuracion.solar.irradiancia, configuracion.solar.elevacionDeg, configuracion.solar.temperaturaCeldaC);
    physics.setBmsConfig(configuracion.bms.vMaxCelda, configuracion.bms.vMinCelda, configuracion.bms.regen);
    physics.setEnvironment({ headwindSpeed: configuracion.ambiente.vientoMs, roadSlopeAngle: configuracion.ambiente.pendienteRad, shadowFraction: configuracion.ambiente.sombra });
  }
  return physics;
}
