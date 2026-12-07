// Verificaciones del motor físico (áreas 14–19). Referencias calculadas aquí, no con el código probado.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SolarVehiclePhysics, opcionNumerica, QUIMICA_LFP, UNIDADES_TELEMETRIA } from '../sim-physics.js';
import { crearVehiculo, recorrido, frenada, compararRelaciones, compararFrenadas, compararOrientacion, velocidadTeoricaKmh, curvaParVelocidad, PASO_S } from '../src/core/experimentos.js';
import { configuracionPorDefecto } from '../src/core/estado-carro.js';
import { especificaciones, coherenciaCdA, efectoPieza, aplicarAlMotor } from '../src/core/vehiculo.js';
import { IDS_PIEZAS } from '../src/core/catalogo-piezas.js';

const cfg = configuracionPorDefecto();
const correr = (f, s, entradas = {}) => { for (let t = 0; t < s; t += PASO_S) { f.setInputs(entradas.acel ?? 0, entradas.freno ?? 0, 0, entradas.rev ?? 0); f.update(PASO_S); } return f; };

// ---------------------------------------------------------------- 14. Consistencia numérica
test('SUB-14.01: los ceros válidos se respetan (antes `|| defecto` los sustituía)', () => {
  const f = new SolarVehiclePhysics({ regenBrakeRatio: 0, headwindSpeed: 0, roadSlopeAngle: 0, initialSoc: 0, cellTempCoeff: 0 });
  assert.equal(f.regenBrakeRatio, 0); assert.equal(f.soc, 0); assert.equal(f.cellTempCoeff, 0);
  assert.equal(opcionNumerica(0, 5), 0);
});

test('SUB-14.02: NaN e infinitos se rechazan en opciones, entradas y parámetros', () => {
  assert.throws(() => new SolarVehiclePhysics({ mass: NaN }), RangeError);
  assert.throws(() => new SolarVehiclePhysics({ gearRatio: Infinity }), RangeError);
  const f = crearVehiculo(cfg);
  f.setInputs(NaN, 0, 0); assert.equal(f.throttle, 0);
  assert.throws(() => f.setSolarEnvironment(NaN, 45, 30), RangeError);
  assert.throws(() => f.setEnvironment({ headwindSpeed: Infinity }), RangeError);
  f.update(NaN); f.update(-1); assert.ok(Number.isFinite(f.velocity));
});

test('SUB-14.03/14.04: con pasos controlados el resultado casi no depende de los FPS (< 1 %)', () => {
  const run = (fps) => { const f = crearVehiculo(cfg); for (let i = 0; i < fps * 10; i++) { f.setInputs(1, 0, 0); f.avanzar(1 / fps); } return f.distanceTraveled; };
  const a = run(30), b = run(144);
  assert.ok(Math.abs(a - b) / b < 0.01, `30 fps: ${a.toFixed(2)} m · 144 fps: ${b.toFixed(2)} m`);
});

test('SUB-14.05: una pausa larga del navegador no produce saltos', () => {
  const f = crearVehiculo(cfg); f.setInputs(1, 0, 0); f.avanzar(1 / 60); const d0 = f.distanceTraveled;
  f.avanzar(30); // 30 s de pestaña en segundo plano
  assert.ok(f.distanceTraveled - d0 < 2, 'se limita a 0,25 s integrados en subpasos');
});

test('SUB-14.06/14.07: en reversa las fuerzas cambian de signo y el paso por cero es limpio', () => {
  const f = crearVehiculo(cfg); correr(f, 4, { rev: 1 });
  assert.ok(f.velocity < 0 && f.velocity >= -f.maxReverseSpeed - 0.1, `v=${f.velocity}`);
  assert.ok(f.telemetry.netForceN <= 0.5 || f.velocity <= -f.maxReverseSpeed + 0.5);
  correr(f, 3, { acel: 1 }); // acelerar hacia adelante desde reversa: primero frena, cruza cero y avanza
  assert.ok(f.velocity > 0);
  const g = crearVehiculo(cfg); g.velocity = 3; correr(g, 5, { freno: 1 });
  assert.equal(g.velocity, 0, 'frenar hasta detenerse no invierte la marcha');
});

test('SUB-14.08: cada magnitud de la telemetría declara su unidad', () => {
  const f = crearVehiculo(cfg); correr(f, 1, { acel: 0.5 });
  for (const k of Object.keys(f.telemetry)) if (k !== 'energia' && k !== 'bmsProteccion' && k !== 'limitadorRegimen' && k !== 'regenActive') assert.ok(UNIDADES_TELEMETRIA[k], k);
});

// ---------------------------------------------------------------- 15. Energía solar
test('SUB-15.04/15.05: irradiancia cero o sin paneles → sin generación directa; sin paneles → 0 W', () => {
  const sinSol = crearVehiculo({ ...cfg, solar: { ...cfg.solar, irradiancia: 0 } });
  const soloDifusa = sinSol.calculateSolarPower();
  assert.ok(soloDifusa < 200 && soloDifusa >= 0, 'solo queda la difusa');
  const sinPaneles = crearVehiculo(cfg, IDS_PIEZAS.filter((id) => id !== 20));
  assert.equal(sinPaneles.calculateSolarPower(), 0);
});

test('SUB-15.06: el factor de sombra se limita a [0, 1] y reduce la directa', () => {
  const f = crearVehiculo(cfg); f.setEnvironment({ shadowFraction: 5 }); assert.equal(f.shadowFraction, 1);
  const lleno = f.calculateSolarPower(); f.setEnvironment({ shadowFraction: -2 }); assert.equal(f.shadowFraction, 0);
  assert.ok(f.calculateSolarPower() < lleno);
});

test('SUB-15.01/15.02/15.03: directa = DNI·sen(elevación) en panel horizontal; difusa y reflejada se suman aparte', () => {
  const f = crearVehiculo({ ...cfg, solar: { irradiancia: 800, elevacionDeg: 30, temperaturaCeldaC: 25 } });
  f.diffuseIrradiance = 0; f.groundAlbedo = 0; f.cellTempCoeff = 0; f.dirtFactor = 1; f.mpptEfficiency = 1;
  const esperado = 800 * Math.sin(Math.PI / 6) * 4.0 * f.cellEfficiency; // fórmula educativa con ángulo de ELEVACIÓN
  assert.ok(Math.abs(f.calculateSolarPower() - esperado) / esperado < 1e-9);
  const orientacion = compararOrientacion([15, 45, 90]);
  assert.ok(orientacion[0].potenciaW < orientacion[1].potenciaW && orientacion[1].potenciaW < orientacion[2].potenciaW);
});

// ---------------------------------------------------------------- 16. Batería y BMS
test('SUB-16.01/16.03: química LiFePO4 coherente: 30 s × 3,2 V = 96 V; 5,2 kWh / 96 V = 54,2 Ah', () => {
  const f = crearVehiculo(cfg);
  assert.equal(f.cellVMax, QUIMICA_LFP.vMaxCelda); assert.equal(f.cellVMin, QUIMICA_LFP.vMinCelda);
  assert.equal(f.seriesCells * QUIMICA_LFP.vNominalCelda, f.nominalVoltage);
  assert.ok(Math.abs(f.capacityAh - 5200 / 96) < 1e-9);
  for (let soc = 0; soc <= 100; soc += 10) { const v = f.lookupOpenCircuitVoltage(soc) / f.seriesCells; assert.ok(v >= 2.5 && v <= 3.65, `${soc} %: ${v}`); }
});

test('SUB-16.04/16.05/16.06: SoC en [0, 100]; agotada no tracciona; llena no regenera', () => {
  const f = crearVehiculo(cfg); f.soc = 0.5; correr(f, 2, { acel: 1 });
  assert.equal(f.telemetry.motorTorqueNm, 0); assert.equal(f.telemetry.bmsProteccion, 'soc_agotado'); assert.ok(f.soc >= 0);
  const g = crearVehiculo(cfg); g.soc = 99; g.velocity = 15; correr(g, 1, { freno: 0.5 });
  assert.equal(g.energia.regeneradaWh, 0); assert.ok(g.soc <= 100); assert.equal(g.telemetry.bmsProteccion, 'sobretension');
});

test('SUB-16.07: el umbral inferior debe ser menor que el superior', () => {
  const f = crearVehiculo(cfg);
  assert.throws(() => f.setBmsConfig(3.0, 3.2, 0.5), /menor/);
  f.setBmsConfig(4.2, 2.0, 0.5); assert.equal(f.bmsOvervoltageThreshold, 3.65); assert.equal(f.bmsUndervoltageThreshold, 2.5);
});

test('SUB-16.09: balance energético: batería ≈ tracción − solar − regeneración (± pérdidas internas)', () => {
  const f = crearVehiculo(cfg); correr(f, 20, { acel: 0.8 }); correr(f, 6, { freno: 0.3 });
  const e = f.energia; const balance = e.traccionWh - e.solarWh - e.regeneradaWh;
  assert.ok(Math.abs(e.bateriaNetaWh - balance) / Math.abs(balance) < 0.05, `batería ${e.bateriaNetaWh.toFixed(2)} vs ${balance.toFixed(2)}`);
});

// ---------------------------------------------------------------- 17. Motor y transmisión
test('SUB-17.01: par × velocidad angular ≤ potencia máxima en toda la curva', () => {
  const f = crearVehiculo(cfg);
  for (const p of curvaParVelocidad(f)) assert.ok(p.parNm * Math.max(2, (p.rpm * 2 * Math.PI) / 60) <= f.maxMotorPower + 2); // ±2 W por redondeo a 0,01 N·m
});

test('SUB-17.02/17.03/17.05: la relación afecta la simulación; la velocidad alcanzable no supera la teórica (limitador)', () => {
  const [corta, larga] = compararRelaciones([2.5, 7.5], cfg, { distanciaM: 200 });
  assert.notDeepEqual(corta, larga);
  const vTeo = velocidadTeoricaKmh(7.5);
  const f = crearVehiculo({ ...cfg, transmision: { relacion: 7.5 } }); correr(f, 60, { acel: 1 });
  assert.ok(f.velocity * 3.6 <= vTeo + 1.5, `alcanzable ${(f.velocity * 3.6).toFixed(1)} km/h · teórica ${vTeo.toFixed(1)} km/h`);
});

test('SUB-17.06: las inercias equivalentes aumentan la masa efectiva y dependen de la relación', () => {
  const a = crearVehiculo({ ...cfg, transmision: { relacion: 3 } }); const b = crearVehiculo({ ...cfg, transmision: { relacion: 7 } });
  assert.ok(a.effectiveMass > a.mass && b.effectiveMass > a.effectiveMass);
});

test('SUB-17.07: pérdidas de transmisión e inversor se aplican una sola vez', () => {
  const f = crearVehiculo(cfg); correr(f, 5, { acel: 0.6 });
  const t = f.telemetry; const pMec = t.motorTorqueNm * (t.motorRpm * 2 * Math.PI / 60);
  assert.ok(t.motorPowerW > pMec, 'la potencia eléctrica incluye pérdidas');
  assert.ok(pMec / t.motorPowerW > 0.7, 'pero no se duplican (eficiencia razonable)');
});

// ---------------------------------------------------------------- 18. Frenado y regeneración
test('SUB-18.01/18.03/18.04/18.05: regen 0 no recupera; bajo el umbral no regenera; nunca más energía que la disipada', () => {
  const [cero, media] = compararFrenadas([0, 0.5]);
  assert.equal(cero.regeneradaWh, 0);
  assert.ok(media.regeneradaWh > 0 && media.regeneradaWh < media.frenadoDisipadoWh && media.regeneradaWh < media.energiaCineticaWh);
  const lenta = crearVehiculo(cfg); lenta.velocity = 0.8; correr(lenta, 1, { freno: 0.5 });
  assert.equal(lenta.energia.regeneradaWh, 0, 'por debajo de minRegenVelocity (1 m/s)');
  const f = frenada(cfg, { freno: 0.3 }); assert.ok(f.porcentajeRecuperado <= 100 * 0.74 + 1e-9, 'tope: eficiencia de regeneración');
});

test('SUB-18.02: la carga regenerativa respeta el límite de corriente de carga', () => {
  const f = crearVehiculo(cfg); f.velocity = 25; f.update(PASO_S); f.setInputs(0, 1, 0); f.update(PASO_S);
  assert.ok(-f.telemetry.batteryCurrentA <= f.maxChargeCurrent + 1e-6);
});

// ---------------------------------------------------------------- 19. Aerodinámica, rodadura y pendiente
test('SUB-19.01/19.02/19.03: Cd·A = Cd × A; retirar una pieza revierte exactamente su aporte; el color no cambia nada', () => {
  const todas = especificaciones(IDS_PIEZAS, { concepto: 'catamaran' });
  assert.ok(coherenciaCdA(todas));
  const sin = especificaciones(IDS_PIEZAS.filter((i) => i !== 21), { concepto: 'catamaran' });
  const otraVez = especificaciones(IDS_PIEZAS, { concepto: 'catamaran' });
  assert.deepEqual(otraVez, todas); assert.notEqual(sin.cdA, todas.cdA);
  assert.deepEqual(especificaciones(IDS_PIEZAS, { concepto: 'catamaran', color: '#ff0000' }), todas);
  const ef = efectoPieza(21, IDS_PIEZAS.filter((i) => i !== 21), {}); assert.ok(ef.deltaMasaKg > 0 && ef.explicacionAero.length > 10);
});

test('SUB-06.03: restaurar varias veces no duplica efectos aerodinámicos', () => {
  const f = crearVehiculo(cfg); const cdA = f.cdA;
  for (let i = 0; i < 5; i++) aplicarAlMotor(f, especificaciones(IDS_PIEZAS, cfg.carroceria), cfg);
  assert.equal(f.cdA, cdA);
});

test('SUB-19.05: viento de frente aumenta el arrastre; a favor lo reduce; velocidad relativa cero → sin arrastre', () => {
  const drag = (viento, v = 15) => { const f = crearVehiculo({ ...cfg, ambiente: { ...cfg.ambiente, vientoMs: viento } }); f.velocity = v; f.update(PASO_S); return f.telemetry.aeroDragN; };
  assert.ok(drag(5) > drag(0)); assert.ok(drag(-5) < drag(0)); assert.equal(drag(-15, 15), 0);
});

test('SUB-19.06/19.07: la pendiente y la masa cambian aceleración y consumo', () => {
  const dist = (c, ids = IDS_PIEZAS) => { const f = crearVehiculo(c, ids); correr(f, 10, { acel: 1 }); return f; };
  const plano = dist(cfg); const cuesta = dist({ ...cfg, ambiente: { ...cfg.ambiente, pendienteRad: 0.05 } });
  assert.ok(cuesta.distanceTraveled < plano.distanceTraveled);
  const ligero = crearVehiculo(cfg); ligero.setVehicleSpecs({ mass: 200 }); correr(ligero, 10, { acel: 1 });
  assert.ok(ligero.distanceTraveled > plano.distanceTraveled);
});

test('Sin batería instalada el carro no tracciona (antes se suponían 5,2 kWh)', () => {
  const f = crearVehiculo(cfg, IDS_PIEZAS.filter((i) => i !== 12)); correr(f, 2, { acel: 1 });
  assert.equal(f.velocity, 0); assert.equal(f.telemetry.bmsProteccion, 'sin_bateria');
});

test('Recorrido de referencia: valores numéricos estables (SUB-24.02)', () => {
  const r = recorrido(cfg);
  assert.ok(r.tiempoS > 15 && r.tiempoS < 30, `${r.tiempoS} s`); assert.ok(r.velocidadMaxKmh > 60 && r.velocidadMaxKmh < 90);
  assert.ok(r.energiaTraccionWh > 10 && r.energiaTraccionWh < 50);
});

test('SUB-13.08: el freno de emergencia no regenera y detiene antes que el normal', () => {
  const frenar = (emergencia) => {
    const f = crearVehiculo(configuracionPorDefecto());
    while (f.velocity < 50 / 3.6) { f.setInputs(1, 0, 0); f.update(1 / 120); }
    f.reiniciarContadoresEnergia(); f.frenoEmergencia = emergencia;
    let d = 0; let t = 0;
    while (f.velocity > 0.05 && t < 60) { const x = f.distanceTraveled; f.setInputs(0, emergencia ? 1 : 0.7, 0); f.update(1 / 120); d += f.distanceTraveled - x; t += 1 / 120; }
    return { d, reg: f.energia.regeneradaWh };
  };
  const normal = frenar(false); const emerg = frenar(true);
  assert.equal(emerg.reg, 0);
  assert.ok(normal.reg > 0);
  assert.ok(emerg.d < normal.d, `${emerg.d} < ${normal.d}`);
});

// ---------------------------------------------------------------- Misión: el aviso se anuncia una sola vez
test('Misión: missionSuccess se anuncia UNA vez aunque la interfaz lo consuma (el aviso no se reconstruye en cada paso)', () => {
  const f = crearVehiculo(cfg); f.soc = 80; f.distanceTraveled = 449.9;
  let avisos = 0;
  for (let i = 0; i < 600; i++) {
    f.setInputs(1, 0, 0); f.avanzar(1 / 60);
    if (f.missionSuccess) { f.missionSuccess = false; avisos++; } // lo que hace app.js al mostrar el aviso
  }
  assert.ok(f.distanceTraveled > 450);
  assert.equal(avisos, 1, 'antes se disparaba en cada fotograma y el botón «Volver al taller» nunca recibía el clic');
});

test('Misión: resetVehicle rearma el cerrojo y la misión puede volver a cumplirse', () => {
  const f = crearVehiculo(cfg); f.soc = 80; f.distanceTraveled = 449.9;
  for (let i = 0; i < 60; i++) { f.setInputs(1, 0, 0); f.avanzar(1 / 60); }
  assert.equal(f.missionResolved, true);
  f.missionSuccess = false;
  f.resetVehicle(); f.soc = 80;
  assert.equal(f.missionResolved, false);
  f.distanceTraveled = 449.9;
  for (let i = 0; i < 60; i++) { f.setInputs(1, 0, 0); f.avanzar(1 / 60); }
  assert.equal(f.missionSuccess, true);
});

test('Misión: missionFailed también se anuncia una sola vez', () => {
  const f = crearVehiculo(cfg); f.soc = 0.1; f.velocity = 0;
  let avisos = 0;
  for (let i = 0; i < 300; i++) { f.setInputs(0, 0, 0); f.avanzar(1 / 60); if (f.missionFailed) { f.missionFailed = false; avisos++; } }
  assert.ok(avisos <= 1);
});
