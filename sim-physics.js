import { Vector3 } from "@babylonjs/core/Maths/math.vector.js"; // importación profunda: también funciona en Node (pruebas)

/** Valor numérico de una opción: acepta 0 como válido y rechaza NaN/Infinity (SUB-14.01, 14.02). */
export function opcionNumerica(valor, defecto, nombre = "valor") {
  if (valor === undefined || valor === null) return defecto;
  const n = Number(valor);
  if (!Number.isFinite(n)) throw new RangeError(`${nombre} debe ser un número finito (recibido: ${valor})`);
  return n;
}
const finito = (v, nombre) => { const n = Number(v); if (!Number.isFinite(n)) throw new RangeError(`${nombre} debe ser un número finito (recibido: ${v})`); return n; };

/** Química del pack (SUB-16.01): el modelo 12 es LiFePO4 → 3,2 V nominal, ventana segura 2,5–3,65 V por celda. */
export const QUIMICA_LFP = Object.freeze({ nombre: "LiFePO4", vNominalCelda: 3.2, vMinCelda: 2.5, vMaxCelda: 3.65, fuente: "Hojas de datos típicas LFP (p. ej. A123/CATL): 3,2 V nominal; corte 2,5 V; carga 3,65 V" });

/**
 * Motor Físico y de Dinámica Vehicular de Competición (World Solar Challenge)
 * Implementa los 6 subsistemas acoplados:
 * 1. Dinámica longitudinal con masa efectiva e integración Euler semi-implícita (avance y reversa)
 * 2. Potencia solar real: POA (Directa, Difusa, Albedo), ángulo de incidencia, NOCT, MPPT y sombreado
 * 3. Modelo electroquímico de batería: Conteo de Coulomb, circuito equivalente Rint, curva Voc(SoC), límites BMS
 * 4. Motor eléctrico BLDC: Curva par-velocidad, pérdidas Joule en estator (I^2*Rm), mapa 2D, modelo térmico
 * 5. Freno regenerativo: Cadena de eficiencia, límites de carga, umbral v_min y complemento por fricción
 * 6. Aerodinámica variable: Cd y Af dinámicos según piezas ensambladas/desprendidas y viento relativo
 */

export class SolarVehiclePhysics {
  constructor(options = {}) {
    this.mass = opcionNumerica(options.mass, 285.0, "mass");
    this.wheelRadius = opcionNumerica(options.wheelRadius, 0.28, "wheelRadius");
    this.wheelbase = opcionNumerica(options.wheelbase, 1.95, "wheelbase");
    this.trackWidth = opcionNumerica(options.trackWidth, 1.35, "trackWidth");
    this.cgHeight = opcionNumerica(options.cgHeight, 0.38, "cgHeight");
    this.gravity = opcionNumerica(options.gravity, 9.81, "gravity");
    this.forwardAxis = options.forwardAxis === "x" ? "x" : "z";

    this.wheelInertia = opcionNumerica(options.wheelInertia, 0.18, "wheelInertia");
    this.motorRotorInertia = opcionNumerica(options.motorRotorInertia, 0.016, "motorRotorInertia");
    this.gearRatio = opcionNumerica(options.gearRatio, 4.2, "gearRatio");
    this.transEfficiency = opcionNumerica(options.transEfficiency, 0.96, "transEfficiency");

    this.crr = opcionNumerica(options.crr, 0.0035, "crr");
    this.tireFrictionCoeff = opcionNumerica(options.tireFrictionCoeff, 0.92, "tireFrictionCoeff");
    this.roadSlopeAngle = opcionNumerica(options.roadSlopeAngle, 0.0, "roadSlopeAngle");
    this.mechDriveFactor = 1.0;
    this.mechGripFactor = 1.0;

    this.baseCd = opcionNumerica(options.baseCd, 0.135, "baseCd");
    this.baseFrontalArea = opcionNumerica(options.baseFrontalArea, 0.88, "baseFrontalArea");
    this.cd = this.baseCd;
    this.frontalArea = this.baseFrontalArea;
    this.cdA = this.cd * this.frontalArea;
    this.airDensity = opcionNumerica(options.airDensity, 1.204, "airDensity");
    this.headwindSpeed = opcionNumerica(options.headwindSpeed, 0.0, "headwindSpeed");
    this.assembledAeroDeltas = new Map();

    this.maxTorque = opcionNumerica(options.maxTorque, 82.0, "maxTorque");
    this.maxMotorPower = opcionNumerica(options.maxMotorPower, 4000.0, "maxMotorPower");
    this.maxRpm = opcionNumerica(options.maxRpm, 4800.0, "maxRpm");
    this.maxReverseSpeed = opcionNumerica(options.maxReverseSpeed, 5.0, "maxReverseSpeed");
    this.kt = 0.58;
    this.rm = 0.038;
    this.inverterEfficiency = opcionNumerica(options.inverterEfficiency, 0.96, "inverterEfficiency");
    this.motorThermalCapacity = opcionNumerica(options.motorThermalCapacity, 2800.0, "motorThermalCapacity");
    this.motorThermalResistance = opcionNumerica(options.motorThermalResistance, 0.42, "motorThermalResistance");
    this.motorTempC = 30.0;
    this.maxMotorRpmUsable = this.maxRpm; // limitador de régimen (SUB-17.05)

    this.batteryCapacityKwh = opcionNumerica(options.batteryCapacityKwh, 5.2, "batteryCapacityKwh");
    this.nominalVoltage = opcionNumerica(options.nominalVoltage, 96.0, "nominalVoltage");
    this.seriesCells = opcionNumerica(options.seriesCells, 30, "seriesCells");
    this.capacityAh = (this.batteryCapacityKwh * 1000.0) / this.nominalVoltage;
    this.soc = opcionNumerica(options.initialSoc, 88.0, "initialSoc");
    this.coulombicEfficiency = opcionNumerica(options.coulombicEfficiency, 0.995, "coulombicEfficiency");
    this.internalResistanceRef = opcionNumerica(options.internalResistance, 0.065, "internalResistance");
    this.alphaR = -0.004;
    this.batteryTempC = 27.5;

    this.maxContinuousDischargeCurrent = 160.0;
    this.maxChargeCurrent = 75.0;
    this.quimica = QUIMICA_LFP;
    this.cellVMin = QUIMICA_LFP.vMinCelda;
    this.cellVMax = QUIMICA_LFP.vMaxCelda;
    this.bmsUndervoltageThreshold = this.cellVMin;
    this.bmsOvervoltageThreshold = this.cellVMax;

    this.regenBrakeRatio = opcionNumerica(options.regenBrakeRatio, 0.50, "regenBrakeRatio");
    this.maxRegenTorque = opcionNumerica(options.maxRegenTorque, 28.0, "maxRegenTorque");
    this.maxRegenPower = opcionNumerica(options.maxRegenPower, 2800.0, "maxRegenPower");
    this.regenEfficiency = opcionNumerica(options.regenEfficiency, 0.74, "regenEfficiency");
    this.minRegenVelocity = 1.0;
    // Freno de emergencia (SUB-13.08): fricción máxima y SIN regeneración; el freno normal mezcla regeneración + fricción.
    this.frenoEmergencia = false;
    this.regenActive = false;
    this.regenPowerW = 0.0;

    this.solarIrradiance = opcionNumerica(options.solarIrradiance, 1000.0, "solarIrradiance");
    this.diffuseIrradiance = opcionNumerica(options.diffuseIrradiance, 140.0, "diffuseIrradiance");
    this.sunElevationAngleDeg = 65.0;
    this.panelArea = opcionNumerica(options.panelArea, 4.0, "panelArea");
    this.hasSolarPanels = true;
    this.cellEfficiency = opcionNumerica(options.cellEfficiency, 0.238, "cellEfficiency");
    this.cellTempCoeff = opcionNumerica(options.cellTempCoeff, -0.0036, "cellTempCoeff");
    this.cellTemperature = 35.0;
    this.noct = opcionNumerica(options.noct, 45.0, "noct");
    this.mpptEfficiency = opcionNumerica(options.mpptEfficiency, 0.97, "mpptEfficiency");
    this.dirtFactor = opcionNumerica(options.dirtFactor, 0.98, "dirtFactor");
    this.shadowFraction = 1.0;
    this.groundAlbedo = 0.20;

    this.position = options.position ? options.position.clone() : new Vector3(0, 0.35, -4);
    this.velocity = 0.0;
    this.steeringAngle = 0.0;
    this.headingAngle = 0.0;
    this.accelLongitudinal = 0.0;
    this.accelLateral = 0.0;
    this.pitchAngle = 0.0;
    this.rollAngle = 0.0;
    this.lateralSlip = 0.0;

    this.throttle = 0.0;
    this.brake = 0.0;
    this.reverse = 0.0;
    this.distanceTraveled = 0.0;
    this.lapTime = 0.0;
    this.missionSuccess = false;
    this.missionFailed = false;
    this.missionResolved = false; // cerrojo: el resultado de la misión se anuncia UNA sola vez por recorrido
    this.bmsProteccion = null;
    this.reiniciarContadoresEnergia();

    this.telemetry = this.getInitialTelemetry();
  }

  /**
   * Contadores de energía (SUB-15.09, 16.09, 18.06–18.09). Todos en Wh salvo indicación.
   * - solarWh: energía eléctrica entregada por el MPPT.
   * - traccionWh: energía eléctrica consumida por el inversor/motor.
   * - perdidasMotorWh: parte de la anterior que se pierde en cobre, hierro e inversor.
   * - regeneradaWh: energía eléctrica devuelta a la batería al frenar.
   * - frenadoDisipadoWh: energía cinética que retiraron los frenos (regenerativo + fricción): DENOMINADOR del % recuperado.
   * - bateriaNetaWh: energía neta que salió de la batería (positivo = descarga).
   */
  reiniciarContadoresEnergia() {
    this.energia = { solarWh: 0, traccionWh: 0, perdidasMotorWh: 0, regeneradaWh: 0, frenadoDisipadoWh: 0, bateriaNetaWh: 0 };
  }

  /** % recuperado = energía regenerada ÷ energía cinética disipada por los frenos (SUB-18.06). null si no se ha frenado. */
  get porcentajeRecuperado() {
    return this.energia.frenadoDisipadoWh > 1e-6 ? (this.energia.regeneradaWh / this.energia.frenadoDisipadoWh) * 100 : null;
  }

  get effectiveMass() {
    const wheelsInertiaEquiv = (4.0 * this.wheelInertia) / Math.pow(this.wheelRadius, 2);
    const motorInertiaEquiv = (this.motorRotorInertia * Math.pow(this.gearRatio, 2)) / Math.pow(this.wheelRadius, 2);
    return this.mass + wheelsInertiaEquiv + motorInertiaEquiv;
  }

  setInputs(throttle, brake, steer, reverse = 0.0) {
    if (![throttle, brake, steer, reverse].every(Number.isFinite)) return; // entradas no finitas se ignoran (SUB-14.02)
    this.throttle = Math.max(0.0, Math.min(1.0, throttle));
    this.brake = Math.max(0.0, Math.min(1.0, brake));
    this.steeringAngle = Math.max(-0.45, Math.min(0.45, steer));
    this.reverse = Math.max(0.0, Math.min(1.0, reverse));
  }

  setBodyworkCdA(cdA) {
    cdA = finito(cdA, "cdA");
    this.cdA = Math.max(0.08, cdA);
    this.cd = this.cdA / Math.max(0.5, this.frontalArea);
  }

  /**
   * Umbrales del BMS por celda y fracción de freno regenerativo (SUB-16.07, 18.01).
   * Rechaza umbrales invertidos o fuera de la ventana segura de la química; regenRatio = 0 es válido (sin regeneración).
   */
  setBmsConfig(overV, underV, regenRatio) {
    overV = finito(overV, "vMax"); underV = finito(underV, "vMin"); regenRatio = finito(regenRatio, "regenRatio");
    if (underV >= overV) throw new RangeError(`El umbral inferior (${underV} V) debe ser menor que el superior (${overV} V)`);
    this.bmsOvervoltageThreshold = Math.min(this.cellVMax, overV);
    this.bmsUndervoltageThreshold = Math.max(this.cellVMin, underV);
    this.regenBrakeRatio = Math.max(0.0, Math.min(0.90, regenRatio));
  }

  setSolarEnvironment(irradiance, sunAngleDeg, cellTemp) {
    irradiance = finito(irradiance, "irradiancia"); sunAngleDeg = finito(sunAngleDeg, "elevación solar"); cellTemp = finito(cellTemp, "temperatura de celda");
    this.solarIrradiance = Math.max(0.0, irradiance);
    this.sunElevationAngleDeg = Math.max(0.0, Math.min(90.0, sunAngleDeg));
    this.cellTemperature = Math.max(0.0, cellTemp);
  }

  /** headwindSpeed en m/s (positivo = viento de frente), roadSlopeAngle en radianes, shadowFraction 0 (sombra total) … 1 (sin sombra). */
  setEnvironment({ headwindSpeed, roadSlopeAngle, shadowFraction } = {}) {
    if (headwindSpeed !== undefined) this.headwindSpeed = finito(headwindSpeed, "viento");
    if (roadSlopeAngle !== undefined) this.roadSlopeAngle = Math.max(-0.35, Math.min(0.35, finito(roadSlopeAngle, "pendiente")));
    if (shadowFraction !== undefined) this.shadowFraction = Math.max(0.0, Math.min(1.0, finito(shadowFraction, "sombra")));
  }

  setVehicleSpecs({ mass, capacityKwh, panelArea, hasSolarPanels } = {}) {
    if (mass !== undefined) this.mass = Math.max(80.0, finito(mass, "masa"));
    if (capacityKwh !== undefined && finito(capacityKwh, "capacidad") > 0) {
      this.batteryCapacityKwh = capacityKwh;
      this.capacityAh = (this.batteryCapacityKwh * 1000.0) / this.nominalVoltage;
    }
    if (panelArea !== undefined) this.panelArea = Math.max(0.0, finito(panelArea, "área de paneles"));
    if (hasSolarPanels !== undefined) this.hasSolarPanels = !!hasSolarPanels;
  }

  setMechanicalHealth({ driveFactor = 1.0, gripFactor = 1.0 } = {}) {
    this.mechDriveFactor = Math.max(0.2, Math.min(1.0, driveFactor));
    this.mechGripFactor = Math.max(0.25, Math.min(1.0, gripFactor));
  }

  /** Registra la contribución aerodinámica de una pieza. Idempotente: restaurar dos veces no la duplica (SUB-06.03). */
  updateAssembledAeroPart(partId, deltaCd, deltaAf) {
    this.assembledAeroDeltas.set(partId, { deltaCd: finito(deltaCd ?? 0, "deltaCd"), deltaAf: finito(deltaAf ?? 0, "deltaAf") });
    this.recalculateAeroParameters();
  }

  removeAssembledAeroPart(partId) {
    this.assembledAeroDeltas.delete(partId);
    this.recalculateAeroParameters();
  }

  clearAssembledAeroParts() {
    this.assembledAeroDeltas.clear();
    this.recalculateAeroParameters();
  }

  recalculateAeroParameters() {
    let totCd = this.baseCd;
    let totAf = this.baseFrontalArea;
    this.assembledAeroDeltas.forEach((p) => {
      totCd += p.deltaCd || 0;
      totAf += p.deltaAf || 0;
    });
    this.cd = Math.max(0.09, totCd);
    this.frontalArea = Math.max(0.65, totAf);
    this.cdA = this.cd * this.frontalArea;
  }

  calculateSolarPower() {
    if (!this.hasSolarPanels || this.panelArea <= 0) return 0.0;

    const radSun = (this.sunElevationAngleDeg * Math.PI) / 180.0;
    const cosIncidence = Math.max(0.0, Math.sin(radSun));

    const directPOA = this.solarIrradiance * cosIncidence * this.shadowFraction;
    const diffusePOA = this.diffuseIrradiance * (0.4 + 0.6 * this.shadowFraction);
    const groundReflectedPOA = (this.solarIrradiance * cosIncidence + this.diffuseIrradiance) * this.groundAlbedo * 0.05;
    const totalPOA = directPOA + diffusePOA + groundReflectedPOA;

    const ambientTemp = 25.0;
    const estimatedCellTemp = ambientTemp + ((this.noct - 20.0) / 800.0) * totalPOA;
    const effectiveCellTemp = Math.max(this.cellTemperature, estimatedCellTemp);

    const deltaT = effectiveCellTemp - 25.0;
    const tempEfficiencyFactor = Math.max(0.70, 1.0 + this.cellTempCoeff * deltaT);

    const rawPower = totalPOA * this.panelArea * this.cellEfficiency;
    const netPower = rawPower * tempEfficiencyFactor * this.mpptEfficiency * this.dirtFactor;

    return Math.max(0.0, netPower);
  }

  lookupOpenCircuitVoltage(socPct) {
    const s = Math.max(0.0, Math.min(100.0, socPct)) / 100.0;
    let vCell = 3.02 + 0.36 * s;
    if (s < 0.15) {
      vCell -= 0.18 * Math.exp(-12.0 * s);
    } else if (s > 0.85) {
      vCell += 0.09 * Math.exp(10.0 * (s - 0.85));
    }
    return Math.max(2.5, Math.min(this.cellVMax, vCell)) * this.seriesCells;
  }

  getInternalResistance() {
    const deltaT = this.batteryTempC - 25.0;
    return Math.max(0.02, this.internalResistanceRef * (1.0 + this.alphaR * deltaT));
  }

  getBatteryCurrentLimits(voc, r0) {
    const maxVPack = this.bmsOvervoltageThreshold * this.seriesCells;
    const minVPack = this.bmsUndervoltageThreshold * this.seriesCells;

    const iDischargeOhmic = (voc - minVPack) / Math.max(0.005, r0);
    const iChargeOhmic = (maxVPack - voc) / Math.max(0.005, r0);

    const maxDischargeCurrent = Math.max(0.0, Math.min(this.maxContinuousDischargeCurrent, iDischargeOhmic));
    const maxChargeCurrent = Math.max(0.0, Math.min(this.maxChargeCurrent, iChargeOhmic));

    return { maxDischargeCurrent, maxChargeCurrent };
  }

  calculateMotorEfficiency(torqueNm, rpm) {
    const normT = Math.min(1.0, Math.max(0.0, Math.abs(torqueNm) / this.maxTorque));
    const normW = Math.min(1.0, Math.max(0.0, Math.abs(rpm) / this.maxRpm));

    const baseEff = 0.86;
    const sweetSpot = 0.08 * (1.0 - Math.pow(normT - 0.65, 2)) * (1.0 - Math.pow(normW - 0.60, 2));
    const lowSpeedPenalty = normW < 0.15 ? (0.15 - normW) * 0.40 : 0.0;

    return Math.max(0.72, Math.min(0.95, baseEff + sweetSpot - lowSpeedPenalty));
  }

  /**
   * Avanza un intervalo de tiempo con subpasos fijos (SUB-14.03, 14.04, 14.05): el resultado casi no depende de los FPS
   * y una pausa larga del navegador no produce un salto (se limita a maxTotal y se integra en pasos de `paso`).
   */
  avanzar(dtTotal, { paso = 1 / 120, maxTotal = 0.25 } = {}) {
    if (!Number.isFinite(dtTotal) || dtTotal <= 0) return this.telemetry;
    let restante = Math.min(dtTotal, maxTotal);
    while (restante > 1e-9) { const h = Math.min(paso, restante); this.update(h); restante -= h; }
    return this.telemetry;
  }

  update(dt) {
    if (!Number.isFinite(dt) || dt <= 0) return this.telemetry;
    if (dt > 0.1) dt = 0.1; // un único paso nunca supera 100 ms

    const absSpeed = Math.abs(this.velocity);

    const wheelAngularVel = absSpeed / this.wheelRadius;
    const wheelRpm = (wheelAngularVel / (2.0 * Math.PI)) * 60.0;
    const motorAngularVel = wheelAngularVel * this.gearRatio;
    const motorRpm = Math.max(0.0, Math.min(this.maxRpm, wheelRpm * this.gearRatio));

    const voc = this.lookupOpenCircuitVoltage(this.soc);
    const r0 = this.getInternalResistance();
    const { maxDischargeCurrent, maxChargeCurrent } = this.getBatteryCurrentLimits(voc, r0);
    const maxBatteryDischargePower = voc * maxDischargeCurrent;

    const minOmega = 2.0;
    const motorW = Math.max(minOmega, motorAngularVel);

    const torqueLimitMech = this.maxMotorPower / motorW;
    const approxMotorEff = 0.91;
    const torqueLimitElec = (maxBatteryDischargePower * approxMotorEff * this.inverterEfficiency) / motorW;
    const availableMotorTorque = Math.max(0.0, Math.min(this.maxTorque, torqueLimitMech, torqueLimitElec)) * this.mechDriveFactor;

    let motorTorque = 0.0;
    let driveSign = 1.0;

    const rpmSinLimite = wheelRpm * this.gearRatio;
    const limitadorRegimen = rpmSinLimite >= this.maxMotorRpmUsable; // corte de inyección eléctrico al régimen máximo (SUB-17.05)
    if (this.throttle > 0.01 && this.velocity >= -0.25 && !limitadorRegimen) {
      motorTorque = this.throttle * availableMotorTorque;
      driveSign = 1.0;
    } else if (this.reverse > 0.01 && this.velocity <= 0.25 && absSpeed < this.maxReverseSpeed) {
      motorTorque = this.reverse * availableMotorTorque * 0.55;
      driveSign = -1.0;
    }

    let proteccion = null;
    if (this.sinBateria) { motorTorque = 0.0; proteccion = "sin_bateria"; }
    else if (this.soc <= 0.8) { motorTorque = 0.0; proteccion = "soc_agotado"; }
    else if (motorTorque > 0 && maxDischargeCurrent <= 1.0) proteccion = "subtension";

    const motorMechPower = motorTorque * motorAngularVel;
    const statorCurrent = motorTorque > 0.0 ? Math.min(160.0, motorTorque / this.kt) : 0.0;
    const copperLossW = Math.pow(statorCurrent, 2) * this.rm;
    const ironLossW = motorRpm > 10 ? (motorRpm / 4500.0) * 45.0 : 0.0;

    const motorElecPower = motorTorque > 0.0
      ? (motorMechPower + copperLossW + ironLossW) / this.inverterEfficiency
      : 0.0;

    const motorEfficiency = motorElecPower > 0.0
      ? Math.min(0.96, motorMechPower / motorElecPower)
      : this.calculateMotorEfficiency(motorTorque, motorRpm);

    const motorLossW = Math.max(0.0, motorElecPower - motorMechPower);
    const coolingMotor = (this.motorTempC - 25.0) / this.motorThermalResistance + (absSpeed * 0.85);
    this.motorTempC += ((motorLossW - coolingMotor) / this.motorThermalCapacity) * dt;
    this.motorTempC = Math.max(20.0, Math.min(135.0, this.motorTempC));

    const F_t_raw = (motorTorque * this.gearRatio * this.transEfficiency) / this.wheelRadius;
    const normalRearAxle = this.mass * this.gravity * 0.55;
    const maxTractionGrip = normalRearAxle * this.tireFrictionCoeff * this.mechGripFactor;
    const F_t = driveSign * Math.min(F_t_raw, maxTractionGrip);

    const effectiveBrakeCmd = (this.brake > 0.02 || (this.reverse > 0.02 && this.velocity > 0.25) || (this.throttle > 0.02 && this.velocity < -0.25))
      ? Math.max(this.brake, this.reverse, this.throttle)
      : 0.0;

    const maxVehicleBrakeForce = this.mass * this.gravity * this.tireFrictionCoeff * this.mechGripFactor;
    const requestedBrakeForce = effectiveBrakeCmd * maxVehicleBrakeForce;

    let regenForce = 0.0;
    let regenElecPowerW = 0.0;
    const isRegenPermitted = !this.frenoEmergencia && this.regenBrakeRatio > 0 && this.soc < 98.2 && absSpeed >= this.minRegenVelocity && maxChargeCurrent > 1.0;
    if (this.brake > 0.02 && absSpeed >= this.minRegenVelocity && this.regenBrakeRatio > 0 && (this.soc >= 98.2 || maxChargeCurrent <= 1.0)) proteccion = "sobretension";

    if (effectiveBrakeCmd > 0.02 && isRegenPermitted) {
      // Complemento regenerativo/fricción (SUB-18.04): la fracción `regenBrakeRatio` de la fuerza de frenado pedida la intenta
      // dar el motor como generador; lo que no puede (límite de par del motor × G, potencia máxima o carga de la batería) lo da la fricción.
      // maxRegenTorque es par en el EJE DEL MOTOR (antes se aplicaba en la rueda y la regeneración quedaba en ~1 %).
      const requestedRegenTorque = requestedBrakeForce * this.regenBrakeRatio * this.wheelRadius; // par en rueda
      const batteryMaxChargePower = voc * maxChargeCurrent;
      const maxAllowedRegenPower = Math.min(this.maxRegenPower, batteryMaxChargePower / Math.max(0.05, this.regenEfficiency));

      const torqueLimitRegen = Math.min(this.maxRegenTorque * this.gearRatio, maxAllowedRegenPower / Math.max(1.0, wheelAngularVel));
      const appliedRegenTorque = Math.min(requestedRegenTorque, torqueLimitRegen);

      const regenMechPower = appliedRegenTorque * wheelAngularVel;
      regenElecPowerW = regenMechPower * this.regenEfficiency;
      regenForce = appliedRegenTorque / this.wheelRadius;
    }

    this.regenActive = regenForce > 0.5;
    this.regenPowerW = regenElecPowerW;

    const remainingBrakeForce = Math.max(0.0, requestedBrakeForce - regenForce);
    const velSign = this.velocity >= 0 ? 1.0 : -1.0;
    const totalBrakeForce = absSpeed > 0.02 ? velSign * (regenForce + remainingBrakeForce) : 0.0;

    const cosTheta = Math.cos(this.roadSlopeAngle);
    const sinTheta = Math.sin(this.roadSlopeAngle);
    const F_rr = absSpeed > 0.01 ? velSign * (this.crr * this.mass * this.gravity * cosTheta) : 0.0;

    const vRel = this.velocity + this.headwindSpeed;
    const F_aero = 0.5 * this.airDensity * this.cdA * Math.pow(vRel, 2) * (vRel >= 0 ? 1.0 : -1.0);
    const F_grade = this.mass * this.gravity * sinTheta;

    let F_net = F_t - F_rr - F_aero - F_grade - totalBrakeForce;

    if (absSpeed <= 0.02 && Math.abs(F_t) < 0.1 && Math.abs(F_grade) < 0.5) {
      F_net = 0.0;
    }

    this.accelLongitudinal = F_net / this.effectiveMass;
    const prevVel = this.velocity;
    let nextVel = prevVel + this.accelLongitudinal * dt;

    if (effectiveBrakeCmd > 0.02 && Math.sign(prevVel) !== 0 && Math.sign(nextVel) !== Math.sign(prevVel) && motorTorque === 0) {
      nextVel = 0.0;
    }
    if (this.throttle === 0 && this.reverse === 0 && Math.abs(nextVel) < 0.02 && Math.abs(F_grade) < 0.5) {
      nextVel = 0.0;
    }
    this.velocity = nextVel;
    // Energía cinética que retiraron los frenos en este paso (denominador del % recuperado).
    const vMedia = Math.abs(prevVel + nextVel) / 2;
    const fuerzaFrenos = Math.abs(totalBrakeForce);

    const solarPowerW = this.calculateSolarPower();
    const netBatteryPower = motorElecPower - solarPowerW - regenElecPowerW;

    let currentA = 0.0;
    if (Math.abs(netBatteryPower) > 0.1) {
      const discriminant = Math.pow(voc, 2) - 4.0 * r0 * netBatteryPower;
      if (discriminant >= 0) {
        currentA = (voc - Math.sqrt(discriminant)) / (2.0 * r0);
      } else {
        currentA = netBatteryPower / voc;
      }
    }

    currentA = Math.max(-maxChargeCurrent, Math.min(maxDischargeCurrent, currentA));
    const terminalVoltage = voc - (currentA * r0);

    const etaCoulomb = currentA < 0 ? this.coulombicEfficiency : 1.0;
    const deltaSoc = ((currentA * etaCoulomb * dt) / (3600.0 * this.capacityAh)) * 100.0;
    this.soc = Math.max(0.0, Math.min(100.0, this.soc - deltaSoc));
    this.bmsProteccion = proteccion;

    const h = dt / 3600;
    this.energia.solarWh += solarPowerW * h;
    this.energia.traccionWh += motorElecPower * h;
    this.energia.perdidasMotorWh += motorLossW * h;
    this.energia.regeneradaWh += regenElecPowerW * h;
    this.energia.frenadoDisipadoWh += fuerzaFrenos * vMedia * h;
    this.energia.bateriaNetaWh += currentA * terminalVoltageEstimada(voc, currentA, r0) * h;

    const jouleHeatW = Math.pow(currentA, 2) * r0;
    const convectiveCoolingW = (this.batteryTempC - 25.0) * (1.1 + absSpeed * 0.40);
    this.batteryTempC += ((jouleHeatW * 0.00035) - convectiveCoolingW * 0.00025) * dt;
    this.batteryTempC = Math.max(18.0, Math.min(70.0, this.batteryTempC));

    const yawRate = (this.velocity / this.wheelbase) * Math.sin(this.steeringAngle);
    this.headingAngle += yawRate * dt;

    this.accelLateral = this.velocity * yawRate;
    const maxGrip = this.gravity * this.tireFrictionCoeff * this.mechGripFactor;
    this.lateralSlip = Math.max(0.0, Math.min(1.0, Math.abs(this.accelLateral) / Math.max(1.0, maxGrip)));

    const targetPitch = (-this.accelLongitudinal * this.cgHeight) / (this.wheelbase * this.gravity * 2.8);
    this.pitchAngle += (targetPitch - this.pitchAngle) * Math.min(1.0, dt * 12.0);

    const targetRoll = (-this.accelLateral * this.cgHeight) / (this.trackWidth * this.gravity * 2.5);
    this.rollAngle += (targetRoll - this.rollAngle) * Math.min(1.0, dt * 14.0);

    if (this.forwardAxis === "x") {
      const dirX = Math.cos(this.headingAngle);
      const dirZ = -Math.sin(this.headingAngle);
      this.position.x += dirX * this.velocity * dt;
      this.position.z += dirZ * this.velocity * dt;
    } else {
      const dirX = Math.sin(this.headingAngle);
      const dirZ = Math.cos(this.headingAngle);
      this.position.x += dirX * this.velocity * dt;
      this.position.z += dirZ * this.velocity * dt;
    }

    this.distanceTraveled += absSpeed * dt;
    this.lapTime += dt;

    // Cerrojo missionResolved: la interfaz consume (pone a false) missionSuccess/missionFailed al mostrar el aviso;
    // sin cerrojo la condición seguía cumpliéndose y el aviso se reconstruía en cada paso, por lo que el botón no recibía el clic.
    if (!this.missionResolved) {
      if (this.distanceTraveled >= 450.0 && this.soc > 10.0) {
        this.missionSuccess = true;
        this.missionResolved = true;
      } else if (this.soc <= 0.6 && absSpeed < 0.1) {
        this.missionFailed = true;
        this.missionResolved = true;
      }
    }

    this.telemetry = {
      speedKmh: Math.round(absSpeed * 3.6 * 10.0) / 10.0,
      signedSpeedKmh: Math.round(this.velocity * 3.6 * 10.0) / 10.0,
      motorRpm: Math.round(motorRpm),
      motorTorqueNm: Math.round(motorTorque * 10.0) / 10.0,
      motorPowerW: Math.round(motorElecPower),
      motorEfficiency: Math.round(motorEfficiency * 100.0) / 100.0,
      motorTempC: Math.round(this.motorTempC * 10.0) / 10.0,
      batterySoc: Math.round(this.soc * 10.0) / 10.0,
      batteryVoltage: Math.round(terminalVoltage * 10.0) / 10.0,
      batteryCurrentA: Math.round(currentA * 10.0) / 10.0,
      batteryTempC: Math.round(this.batteryTempC * 10.0) / 10.0,
      solarPowerW: Math.round(solarPowerW),
      panelTempC: Math.round(this.cellTemperature * 10.0) / 10.0,
      aeroDragN: Math.round(Math.abs(F_aero) * 10.0) / 10.0,
      rollingResistN: Math.round(Math.abs(F_rr) * 10.0) / 10.0,
      netForceN: Math.round(F_net * 10.0) / 10.0,
      distanceM: Math.round(this.distanceTraveled),
      throttlePct: Math.round(this.throttle * 100.0),
      brakePct: Math.round(effectiveBrakeCmd * 100.0),
      regenActive: this.regenActive,
      regenPowerW: Math.round(this.regenPowerW),
      gForceLong: Math.round((this.accelLongitudinal / this.gravity) * 100.0) / 100.0,
      gForceLat: Math.round((this.accelLateral / this.gravity) * 100.0) / 100.0,
      pitchDeg: Math.round((this.pitchAngle * 180.0 / Math.PI) * 10.0) / 10.0,
      rollDeg: Math.round((this.rollAngle * 180.0 / Math.PI) * 10.0) / 10.0,
      lateralSlip: Math.round(this.lateralSlip * 100.0) / 100.0,
      bmsProteccion: this.bmsProteccion,
      limitadorRegimen,
      gradeForceN: Math.round(F_grade * 10.0) / 10.0,
      energia: { ...this.energia },
      porcentajeRecuperado: this.porcentajeRecuperado
    };

    return this.telemetry;
  }

  getInitialTelemetry() {
    return {
      speedKmh: 0,
      signedSpeedKmh: 0,
      motorRpm: 0,
      motorTorqueNm: 0,
      motorPowerW: 0,
      motorEfficiency: 0.92,
      motorTempC: 30.0,
      batterySoc: this.soc,
      batteryVoltage: this.nominalVoltage,
      batteryCurrentA: 0,
      batteryTempC: this.batteryTempC,
      solarPowerW: 0,
      panelTempC: this.cellTemperature,
      aeroDragN: 0,
      rollingResistN: 0,
      netForceN: 0,
      distanceM: 0,
      throttlePct: 0,
      brakePct: 0,
      regenActive: false,
      regenPowerW: 0,
      gForceLong: 0,
      gForceLat: 0,
      pitchDeg: 0,
      rollDeg: 0,
      lateralSlip: 0,
      bmsProteccion: null,
      limitadorRegimen: false,
      gradeForceN: 0,
      energia: { ...this.energia },
      porcentajeRecuperado: null
    };
  }

  resetVehicle(position = new Vector3(0, 0.35, -4)) {
    this.position.copyFrom(position);
    this.velocity = 0.0;
    this.steeringAngle = 0.0;
    this.headingAngle = 0.0;
    this.accelLongitudinal = 0.0;
    this.accelLateral = 0.0;
    this.pitchAngle = 0.0;
    this.rollAngle = 0.0;
    this.lateralSlip = 0.0;
    this.throttle = 0.0;
    this.brake = 0.0;
    this.reverse = 0.0;
    this.distanceTraveled = 0.0;
    this.lapTime = 0.0;
    this.missionSuccess = false;
    this.missionFailed = false;
    this.missionResolved = false;
    this.regenActive = false;
    this.regenPowerW = 0.0;
  }
}

function terminalVoltageEstimada(voc, i, r0) { return voc - i * r0; }

/** Unidades de cada magnitud intercambiada (SUB-14.08). */
export const UNIDADES_TELEMETRIA = Object.freeze({
  speedKmh: "km/h", signedSpeedKmh: "km/h", motorRpm: "rpm", motorTorqueNm: "N·m", motorPowerW: "W", motorEfficiency: "1",
  motorTempC: "°C", batterySoc: "%", batteryVoltage: "V", batteryCurrentA: "A", batteryTempC: "°C", solarPowerW: "W",
  panelTempC: "°C", aeroDragN: "N", rollingResistN: "N", netForceN: "N", distanceM: "m", throttlePct: "%", brakePct: "%",
  regenPowerW: "W", gForceLong: "g", gForceLat: "g", pitchDeg: "°", rollDeg: "°", lateralSlip: "1", gradeForceN: "N",
  porcentajeRecuperado: "%", "energia.*": "Wh"
});
