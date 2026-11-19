import { Vector3 } from "@babylonjs/core";

/**
 * Motor Físico y de Dinámica Vehicular de Competición (World Solar Challenge)
 * Basado en el documento técnico:
 * 1. Dinámica longitudinal con masa efectiva e integración Euler semi-implícita
 * 2. Potencia solar real: POA (Directa, Difusa, Albedo), ángulo de incidencia, NOCT, MPPT
 * 3. Modelo electroquímico de batería: Conteo de Coulomb, circuito equivalente Rint, curva Voc(SoC), límites de corriente
 * 4. Motor eléctrico BLDC: Curva par-velocidad, límite de potencia de batería/mecánica, pérdidas de cobre (I^2*Rm), modelo térmico
 * 5. Freno regenerativo: Cadena de eficiencia, límites térmico/químico de carga, umbral v_min y complemento por fricción
 * 6. Aerodinámica variable: Cd y Af dinámicos según aditamentos/piezas y efecto de viento relativo
 */

export class SolarVehiclePhysics {
  constructor(options = {}) {
    // ==========================================
    // 1. PARÁMETROS GEOMÉTRICOS Y MECÁNICOS BASE
    // ==========================================
    this.mass = options.mass || 285.0; // kg (chasis, piloto, componentes montados)
    this.wheelRadius = options.wheelRadius || 0.28; // m (diámetro ~56 cm)
    this.wheelbase = options.wheelbase || 1.95; // m (distancia entre ejes)
    this.trackWidth = options.trackWidth || 1.35; // m (ancho de vía)
    this.cgHeight = options.cgHeight || 0.38; // m (altura centro de gravedad)
    this.gravity = options.gravity || 9.81; // m/s^2

    // Inercia rotacional equivalente de ruedas, rotor y transmisión
    // I_wheel = 0.5 * m_w * r_w^2 (~0.176 kg*m^2 c/u), I_rotor = 0.015 kg*m^2
    this.wheelInertia = options.wheelInertia || 0.18; // kg*m^2 por rueda (4 ruedas)
    this.motorRotorInertia = options.motorRotorInertia || 0.016; // kg*m^2
    this.gearRatio = options.gearRatio || 4.2; // Reducción fija
    this.transEfficiency = options.transEfficiency || 0.96; // Eficiencia de transmisión

    // Resistencia de rodadura y adherencia de neumáticos solares
    this.crr = options.crr || 0.0035; // Coeficiente de rodadura bajo
    this.tireFrictionCoeff = options.tireFrictionCoeff || 0.92; // Adherencia neumático-asfalto seco
    this.roadSlopeAngle = options.roadSlopeAngle || 0.0; // Radianes de pendiente (theta)

    // ==========================================
    // 2. AERODINÁMICA VARIABLE (CD y Af)
    // ==========================================
    this.baseCd = options.baseCd || 0.135;
    this.baseFrontalArea = options.baseFrontalArea || 0.88; // m^2
    this.cd = this.baseCd;
    this.frontalArea = this.baseFrontalArea;
    this.cdA = this.cd * this.frontalArea; // ~0.118 m^2
    this.airDensity = options.airDensity || 1.204; // kg/m^3 a 20°C
    this.headwindSpeed = options.headwindSpeed || 0.0; // m/s (viento de cara positivo)
    this.assembledAeroDeltas = new Map();

    // ==========================================
    // 3. MOTOR ELÉCTRICO BLDC E INVERSOR
    // ==========================================
    this.maxTorque = options.maxTorque || 82.0; // N*m par máximo térmico/magnético
    this.maxMotorPower = options.maxMotorPower || 4000.0; // W potencia mecánica pico
    this.maxRpm = options.maxRpm || 4800.0;
    this.kt = 0.58; // N*m / A constante de par
    this.rm = 0.038; // Ohmios resistencia de fase
    this.inverterEfficiency = options.inverterEfficiency || 0.96;
    this.motorThermalCapacity = options.motorThermalCapacity || 2800.0; // J/K
    this.motorThermalResistance = options.motorThermalResistance || 0.42; // K/W
    this.motorTempC = 30.0; // °C inicial

    // ==========================================
    // 4. BATERÍA ELECTROQUÍMICA (LiFePO4 / NMC)
    // ==========================================
    this.batteryCapacityKwh = options.batteryCapacityKwh || 5.2; // kWh
    this.nominalVoltage = options.nominalVoltage || 96.0; // V (30 celdas en serie @ 3.2V)
    this.seriesCells = options.seriesCells || 30;
    this.capacityAh = (this.batteryCapacityKwh * 1000.0) / this.nominalVoltage; // ~54.17 Ah
    this.soc = options.initialSoc !== undefined ? options.initialSoc : 88.0; // Porcentaje 0-100%
    this.coulombicEfficiency = options.coulombicEfficiency || 0.995; // 99.5%
    this.internalResistanceRef = options.internalResistance || 0.065; // Ohmios @ 25°C
    this.alphaR = -0.004; // Coeficiente térmico de resistencia interna (1/°C)
    this.batteryTempC = 27.5; // °C

    // Límites de corriente BMS
    this.maxContinuousDischargeCurrent = 160.0; // A
    this.maxChargeCurrent = 75.0; // A
    this.cellVMin = 2.80; // V mínimo por celda
    this.cellVMax = 4.20; // V máximo por celda
    this.bmsUndervoltageThreshold = this.cellVMin;
    this.bmsOvervoltageThreshold = this.cellVMax;

    // ==========================================
    // 5. FRENO REGENERATIVO
    // ==========================================
    this.regenBrakeRatio = options.regenBrakeRatio || 0.50; // Fracción del comando solicitada para regen
    this.maxRegenTorque = options.maxRegenTorque || 28.0; // N*m
    this.maxRegenPower = options.maxRegenPower || 2800.0; // W
    this.regenEfficiency = options.regenEfficiency || 0.74; // n_trans * n_mot * n_inv * n_batt
    this.minRegenVelocity = 1.0; // m/s (~3.6 km/h corte de regen)
    this.regenActive = false;
    this.regenPowerW = 0.0;

    // ==========================================
    // 6. ENTORNO Y GENERACIÓN FOTOVOLTAICA
    // ==========================================
    this.solarIrradiance = options.solarIrradiance || 1000.0; // W/m^2 (Direct Normal)
    this.diffuseIrradiance = options.diffuseIrradiance || 140.0; // W/m^2
    this.sunElevationAngleDeg = 65.0;
    this.panelArea = options.panelArea || 4.0; // m^2
    this.cellEfficiency = options.cellEfficiency || 0.238; // 23.8%
    this.cellTempCoeff = options.cellTempCoeff || -0.0036; // -0.36%/°C
    this.cellTemperature = 35.0; // °C
    this.noct = options.noct || 45.0; // °C NOCT
    this.mpptEfficiency = options.mpptEfficiency || 0.97;
    this.dirtFactor = options.dirtFactor || 0.98;
    this.shadowFraction = 1.0; // 1.0 = completamente iluminado, 0.0 = totalmente sombreado
    this.groundAlbedo = 0.20; // Albedo asfalto/suelo

    // ==========================================
    // 7. VARIABLES DINÁMICAS Y CINEMÁTICA
    // ==========================================
    this.position = new Vector3(0, 0.35, -4);
    this.velocity = 0.0; // m/s
    this.steeringAngle = 0.0; // rad
    this.headingAngle = 0.0; // rad
    this.accelLongitudinal = 0.0; // m/s^2
    this.accelLateral = 0.0; // m/s^2
    this.pitchAngle = 0.0; // rad (cabeceo)
    this.rollAngle = 0.0; // rad (balanceo)
    this.lateralSlip = 0.0; // 0 a 1

    this.throttle = 0.0;
    this.brake = 0.0;
    this.distanceTraveled = 0.0;
    this.lapTime = 0.0;
    this.missionSuccess = false;
    this.missionFailed = false;

    this.telemetry = this.getInitialTelemetry();
  }

  // ==========================================
  // CONFIGURACIÓN Y MÉTODOS DE ENTRADA
  // ==========================================

  get effectiveMass() {
    // Masa efectiva con inercia rotacional equivalente:
    // m_e = m + (4 * I_wheel / r_w^2) + (I_motor * G^2 / r_w^2)
    const wheelsInertiaEquiv = (4.0 * this.wheelInertia) / Math.pow(this.wheelRadius, 2);
    const motorInertiaEquiv = (this.motorRotorInertia * Math.pow(this.gearRatio, 2)) / Math.pow(this.wheelRadius, 2);
    return this.mass + wheelsInertiaEquiv + motorInertiaEquiv;
  }

  setInputs(throttle, brake, steer) {
    this.throttle = Math.max(0.0, Math.min(1.0, throttle));
    this.brake = Math.max(0.0, Math.min(1.0, brake));
    this.steeringAngle = Math.max(-0.45, Math.min(0.45, steer));
  }

  setBodyworkCdA(cdA) {
    this.cdA = Math.max(0.08, cdA);
    this.cd = this.cdA / Math.max(0.5, this.frontalArea);
  }

  setBmsConfig(overV, underV, regenRatio) {
    this.bmsOvervoltageThreshold = overV;
    this.bmsUndervoltageThreshold = underV;
    this.regenBrakeRatio = Math.max(0.0, Math.min(0.90, regenRatio));
  }

  setSolarEnvironment(irradiance, sunAngleDeg, cellTemp) {
    this.solarIrradiance = Math.max(0.0, irradiance);
    this.sunElevationAngleDeg = Math.max(0.0, Math.min(90.0, sunAngleDeg));
    this.cellTemperature = Math.max(0.0, cellTemp);
  }

  setEnvironment({ headwindSpeed = 0, roadSlopeAngle = 0, shadowFraction = 1.0 } = {}) {
    this.headwindSpeed = headwindSpeed;
    this.roadSlopeAngle = roadSlopeAngle;
    this.shadowFraction = Math.max(0.0, Math.min(1.0, shadowFraction));
  }

  updateAssembledAeroPart(partId, deltaCd, deltaAf) {
    this.assembledAeroDeltas.set(partId, { deltaCd, deltaAf });
    this.recalculateAeroParameters();
  }

  removeAssembledAeroPart(partId) {
    this.assembledAeroDeltas.delete(partId);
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

  // ==========================================
  // SUBSISTEMA 1: POTENCIA SOLAR REAL (POA + NOCT + MPPT)
  // ==========================================
  calculateSolarPower() {
    // 1. Ángulo de incidencia con vector solar y normal del panel
    const radSun = (this.sunElevationAngleDeg * Math.PI) / 180.0;
    const cosIncidence = Math.max(0.0, Math.sin(radSun));

    // 2. Irradiancia en el plano del arreglo (Plane of Array - POA)
    const directPOA = this.solarIrradiance * cosIncidence * this.shadowFraction;
    const diffusePOA = this.diffuseIrradiance * (0.4 + 0.6 * this.shadowFraction);
    const groundReflectedPOA = (this.solarIrradiance * cosIncidence + this.diffuseIrradiance) * this.groundAlbedo * 0.05;
    const totalPOA = directPOA + diffusePOA + groundReflectedPOA;

    // 3. Modelo térmico de celda NOCT
    const ambientTemp = 25.0;
    const estimatedCellTemp = ambientTemp + ((this.noct - 20.0) / 800.0) * totalPOA;
    const effectiveCellTemp = Math.max(this.cellTemperature, estimatedCellTemp);

    // 4. Eficiencia dependiente de temperatura
    const deltaT = effectiveCellTemp - 25.0;
    const tempEfficiencyFactor = Math.max(0.70, 1.0 + this.cellTempCoeff * deltaT);

    // 5. Potencia fotovoltaica entregada al bus
    const rawPower = totalPOA * this.panelArea * this.cellEfficiency;
    const netPower = rawPower * tempEfficiencyFactor * this.mpptEfficiency * this.dirtFactor;

    return Math.max(0.0, netPower);
  }

  // ==========================================
  // SUBSISTEMA 2: BATERÍA ELECTROQUÍMICA (Rint + Coulomb)
  // ==========================================
  lookupOpenCircuitVoltage(socPct) {
    // Curva Voc por celda LiFePO4 de 3.2V nominal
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

  // ==========================================
  // SUBSISTEMA 3: MOTOR ELÉCTRICO BLDC Y EFICIENCIA 2D
  // ==========================================
  calculateMotorEfficiency(torqueNm, rpm) {
    const normT = Math.min(1.0, Math.max(0.0, torqueNm / this.maxTorque));
    const normW = Math.min(1.0, Math.max(0.0, rpm / this.maxRpm));

    // Mapa bilineal de eficiencia con zona dulce a régimen medio
    const baseEff = 0.86;
    const sweetSpot = 0.08 * (1.0 - Math.pow(normT - 0.65, 2)) * (1.0 - Math.pow(normW - 0.60, 2));
    const lowSpeedPenalty = normW < 0.15 ? (0.15 - normW) * 0.40 : 0.0;

    return Math.max(0.72, Math.min(0.95, baseEff + sweetSpot - lowSpeedPenalty));
  }

  // ==========================================
  // PASO PRINCIPAL DE SIMULACIÓN A 60 HZ
  // ==========================================
  update(dt) {
    if (dt <= 0 || dt > 0.1) dt = 0.016;

    // 1. Cinemática angular de ruedas y rotor
    const wheelAngularVel = this.velocity / this.wheelRadius; // rad/s
    const wheelRpm = (wheelAngularVel / (2.0 * Math.PI)) * 60.0;
    let motorAngularVel = wheelAngularVel * this.gearRatio;
    let motorRpm = Math.max(0.0, Math.min(this.maxRpm, wheelRpm * this.gearRatio));

    // 2. Parámetros de Batería (Voc y Resistencia)
    const voc = this.lookupOpenCircuitVoltage(this.soc);
    const r0 = this.getInternalResistance();
    const { maxDischargeCurrent, maxChargeCurrent } = this.getBatteryCurrentLimits(voc, r0);
    const maxBatteryDischargePower = voc * maxDischargeCurrent;

    // 3. Par motor solicitado vs disponible
    const minOmega = 2.0; // rad/s para evitar singularidad en reposo
    const motorW = Math.max(minOmega, motorAngularVel);

    // Límites de par:
    // a) Térmico/magnético (maxTorque)
    // b) Potencia mecánica máxima
    // c) Potencia eléctrica disponible de batería
    const torqueLimitMech = (this.maxMotorPower) / motorW;
    const approxMotorEff = 0.91;
    const torqueLimitElec = (maxBatteryDischargePower * approxMotorEff * this.inverterEfficiency) / motorW;

    const availableMotorTorque = Math.max(0.0, Math.min(this.maxTorque, torqueLimitMech, torqueLimitElec));

    let motorTorque = this.throttle * availableMotorTorque;
    if (this.soc <= 0.8) motorTorque = 0.0; // Corte por protección crítica BMS

    // 4. Potencia y Rendimiento del Motor (con pérdidas de cobre en estator incluso a v=0)
    const motorMechPower = motorTorque * motorAngularVel;
    const statorCurrent = motorTorque > 0.0 ? Math.min(160.0, motorTorque / this.kt) : 0.0;
    const copperLossW = Math.pow(statorCurrent, 2) * this.rm;
    const ironLossW = motorRpm > 10 ? (motorRpm / 4500.0) * 45.0 : 0.0;

    const motorElecPower = motorTorque > 0.0
      ? (motorMechPower + copperLossW + ironLossW) / this.inverterEfficiency
      : 0.0;

    const motorEfficiency = motorElecPower > 0.0 ? Math.min(0.96, motorMechPower / motorElecPower) : this.calculateMotorEfficiency(motorTorque, motorRpm);

    // Modelo térmico del devanado del motor
    const motorLossW = Math.max(0.0, motorElecPower - motorMechPower);
    const coolingMotor = (this.motorTempC - 25.0) / this.motorThermalResistance + (this.velocity * 0.85);
    this.motorTempC += ((motorLossW - coolingMotor) / this.motorThermalCapacity) * dt;
    this.motorTempC = Math.max(20.0, Math.min(135.0, this.motorTempC));

    // 5. Fuerza de Tracción Longitudinal en Contacto con el Suelo
    const F_t_raw = (motorTorque * this.gearRatio * this.transEfficiency) / this.wheelRadius;
    // Límite de adherencia en el eje motriz (reparto de carga ~55% atrás)
    const normalRearAxle = this.mass * this.gravity * 0.55;
    const maxTractionGrip = normalRearAxle * this.tireFrictionCoeff;
    const F_t = Math.min(F_t_raw, maxTractionGrip);

    // 6. Freno Regenerativo y Fricción Mecánica
    const maxVehicleBrakeForce = this.mass * this.gravity * this.tireFrictionCoeff;
    const requestedBrakeForce = this.brake * maxVehicleBrakeForce;

    let regenForce = 0.0;
    let regenElecPowerW = 0.0;
    const isRegenPermitted = this.soc < 98.2 && this.velocity >= this.minRegenVelocity && maxChargeCurrent > 1.0;

    if (this.brake > 0.02 && isRegenPermitted) {
      const requestedRegenTorque = this.brake * this.regenBrakeRatio * this.maxRegenTorque;
      const batteryMaxChargePower = voc * maxChargeCurrent;
      const maxAllowedRegenPower = Math.min(this.maxRegenPower, batteryMaxChargePower);

      const torqueLimitRegen = (maxAllowedRegenPower / Math.max(1.0, wheelAngularVel));
      const appliedRegenTorque = Math.min(requestedRegenTorque, torqueLimitRegen);

      const regenMechPower = appliedRegenTorque * wheelAngularVel;
      regenElecPowerW = regenMechPower * this.regenEfficiency;
      regenForce = appliedRegenTorque / this.wheelRadius;
    }

    this.regenActive = regenForce > 0.5;
    this.regenPowerW = regenElecPowerW;

    // Freno mecánico complementario
    const remainingBrakeForce = Math.max(0.0, requestedBrakeForce - regenForce);
    const totalBrakeForce = this.velocity > 0.02 ? (regenForce + remainingBrakeForce) : 0.0;

    // 7. Fuerzas Resistivas Ambientales
    // Resistencia de rodadura: F_rr = Crr * m * g * cos(theta)
    const cosTheta = Math.cos(this.roadSlopeAngle);
    const sinTheta = Math.sin(this.roadSlopeAngle);
    const F_rr = this.velocity > 0.01 ? (this.crr * this.mass * this.gravity * cosTheta) : 0.0;

    // Resistencia aerodinámica: F_aero = 0.5 * rho * CdA * (v + v_wind)^2
    const vRelative = Math.max(0.0, this.velocity + this.headwindSpeed);
    const F_aero = 0.5 * this.airDensity * this.cdA * Math.pow(vRelative, 2);

    // Resistencia por pendiente: F_grade = m * g * sin(theta)
    const F_grade = this.mass * this.gravity * sinTheta;

    // 8. Ecuación de Movimiento Longitudinal (Integración Semi-Implícita de Euler)
    let F_net = F_t - F_rr - F_aero - F_grade - totalBrakeForce;

    // Evitar que la resistencia invierta el carro si estaba casi detenido
    if (this.velocity <= 0.02 && F_net < 0.0 && F_grade <= 0.0) {
      F_net = 0.0;
    }

    this.accelLongitudinal = F_net / this.effectiveMass;
    this.velocity = Math.max(0.0, this.velocity + this.accelLongitudinal * dt);

    // 9. Balance de Potencia y Actualización de Batería
    const solarPowerW = this.calculateSolarPower();
    // Potencia neta sobre la batería: + descargando, - cargando
    const netBatteryPower = motorElecPower - solarPowerW - regenElecPowerW;

    // Corriente de batería: P = V_t * I = (Voc - I*R0) * I  =>  R0*I^2 - Voc*I + P = 0
    let currentA = 0.0;
    if (Math.abs(netBatteryPower) > 0.1) {
      const discriminant = Math.pow(voc, 2) - 4.0 * r0 * netBatteryPower;
      if (discriminant >= 0) {
        currentA = (voc - Math.sqrt(discriminant)) / (2.0 * r0);
      } else {
        currentA = netBatteryPower / voc;
      }
    }

    // Limitar corriente según BMS
    currentA = Math.max(-maxChargeCurrent, Math.min(maxDischargeCurrent, currentA));
    const terminalVoltage = voc - (currentA * r0);

    // Conteo de Coulomb
    // dSoC/dt = -(I * eta_c * dt) / (3600 * Q_Ah)
    const etaCoulomb = currentA < 0 ? this.coulombicEfficiency : 1.0;
    const deltaSoc = ((currentA * etaCoulomb * dt) / (3600.0 * this.capacityAh)) * 100.0;
    this.soc = Math.max(0.0, Math.min(100.0, this.soc - deltaSoc));

    // Calentamiento térmico del pack por efecto Joule (I^2 * R0) y disipación convectiva
    const jouleHeatW = Math.pow(currentA, 2) * r0;
    const convectiveCoolingW = (this.batteryTempC - 25.0) * (1.1 + this.velocity * 0.40);
    this.batteryTempC += ((jouleHeatW * 0.00035) - convectiveCoolingW * 0.00025) * dt;
    this.batteryTempC = Math.max(18.0, Math.min(70.0, this.batteryTempC));

    // 10. Dinámica Lateral y Estabilidad (Yaw, Roll, Pitch)
    const yawRate = (this.velocity / this.wheelbase) * Math.sin(this.steeringAngle);
    this.headingAngle += yawRate * dt;

    this.accelLateral = this.velocity * yawRate; // m/s^2 aceleración centrípeta
    const maxGrip = this.gravity * this.tireFrictionCoeff;
    this.lateralSlip = Math.max(0.0, Math.min(1.0, Math.abs(this.accelLateral) / maxGrip));

    // Cabeceo reactivo (Pitch) por transferencia longitudinal
    const targetPitch = (-this.accelLongitudinal * this.cgHeight) / (this.wheelbase * this.gravity * 2.8);
    this.pitchAngle += (targetPitch - this.pitchAngle) * Math.min(1.0, dt * 12.0);

    // Balanceo reactivo (Roll) por aceleración lateral
    const targetRoll = (-this.accelLateral * this.cgHeight) / (this.trackWidth * this.gravity * 2.5);
    this.rollAngle += (targetRoll - this.rollAngle) * Math.min(1.0, dt * 14.0);

    // 11. Integración de Posición en el Plano X-Z
    const dirX = Math.sin(this.headingAngle);
    const dirZ = Math.cos(this.headingAngle);
    this.position.x += dirX * this.velocity * dt;
    this.position.z += dirZ * this.velocity * dt;

    this.distanceTraveled += this.velocity * dt;
    this.lapTime += dt;

    // 12. Verificación de Misión
    if (this.distanceTraveled >= 450.0 && this.soc > 10.0 && !this.missionSuccess) {
      this.missionSuccess = true;
    }
    if (this.soc <= 0.6 && this.velocity < 0.1 && !this.missionFailed && !this.missionSuccess) {
      this.missionFailed = true;
    }

    // 13. Telemetría consolidada
    this.telemetry = {
      speedKmh: Math.round(this.velocity * 3.6 * 10.0) / 10.0,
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
      aeroDragN: Math.round(F_aero * 10.0) / 10.0,
      rollingResistN: Math.round(F_rr * 10.0) / 10.0,
      netForceN: Math.round(F_net * 10.0) / 10.0,
      distanceM: Math.round(this.distanceTraveled),
      throttlePct: Math.round(this.throttle * 100.0),
      brakePct: Math.round(this.brake * 100.0),
      regenActive: this.regenActive,
      regenPowerW: Math.round(this.regenPowerW),
      gForceLong: Math.round((this.accelLongitudinal / this.gravity) * 100.0) / 100.0,
      gForceLat: Math.round((this.accelLateral / this.gravity) * 100.0) / 100.0,
      pitchDeg: Math.round((this.pitchAngle * 180.0 / Math.PI) * 10.0) / 10.0,
      rollDeg: Math.round((this.rollAngle * 180.0 / Math.PI) * 10.0) / 10.0,
      lateralSlip: Math.round(this.lateralSlip * 100.0) / 100.0
    };

    return this.telemetry;
  }

  getInitialTelemetry() {
    return {
      speedKmh: 0,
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
      lateralSlip: 0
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
    this.distanceTraveled = 0.0;
    this.lapTime = 0.0;
    this.missionSuccess = false;
    this.missionFailed = false;
    this.regenActive = false;
    this.regenPowerW = 0.0;
  }
}
