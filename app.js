import {
  Engine,
  Scene,
  ArcRotateCamera,
  FollowCamera,
  UniversalCamera,
  Vector3,
  Matrix,
  Color3,
  Color4,
  HemisphericLight,
  DirectionalLight,
  PointLight,
  ShadowGenerator,
  StandardMaterial,
  PBRMaterial,
  MeshBuilder,
  DynamicTexture,
  ParticleSystem,
  TransformNode,
  Mesh,
  SceneLoader
} from "@babylonjs/core";
import "@babylonjs/loaders";
import "@babylonjs/loaders/glTF";

import { createSafetyAndTools } from "./piezas/safety-tools.js";
import { createPBRMaterialLibrary, createTireSmokeParticleSystem } from "./pbr-materials.js";
import { SolarVehiclePhysics } from "./sim-physics.js";
import { SteamManager } from "./steam-manager.js";
import { vehicleAudio } from "./sim-audio.js";
import { ProgressManager } from "./progress-manager.js";
import { t, setLanguage, getLanguage } from "./i18n/index.js";

// =========================================================================
// MOTOR BABYLON.JS (100% OFFLINE ES MODULES)
// =========================================================================
const canvas = document.getElementById("renderCanvas");
const engine = new Engine(canvas, true, { preserveDrawingBuffer: true, stencil: true });

function updateLoadingProgress(pct, statusText) {
  const fill = document.getElementById("loading-bar-fill");
  const status = document.getElementById("loading-status");
  if (fill) fill.style.width = `${Math.min(100, Math.max(5, pct))}%`;
  if (status && statusText) status.innerText = statusText;
}

function hideLoadingScreen() {
  const screen = document.getElementById("app-loading-screen");
  if (screen) {
    updateLoadingProgress(100, "¡Laboratorio Solar UPV y 24 piezas listos!");
    setTimeout(() => {
      screen.style.opacity = "0";
      setTimeout(() => screen.remove(), 480);
    }, 250);
  }
}

const GARAGE_X = 0.0;
const GARAGE_Z = 0.0;

// =========================================================================
// 24 PIEZAS CAD REALES CON PROPIEDADES FÍSICAS Y AERODINÁMICAS REALES
// =========================================================================
const PIEZAS_DATA = [
  // =========================================================================
  // FASE 1: ESQUELETO, CABINA, DIRECCIÓN Y SEGURIDAD (12 PIEZAS — MESA NORTE)
  // =========================================================================
  {
    id: 1, fase: "Fase 1: Esqueleto, Cabina y Seguridad (12)", faseSTEAM: "Fase E (Ingeniería)", code: "01", desprendible: false,
    archivos: [{ file: "01_bastidor_inferior.glb", color: "#475569", metallic: 0.85, roughness: 0.28 }],
    nombre: "Bastidor Inferior y Piso Nervado",
    categoria: "01/36 • ESQUELETO ESTRUCTURAL",
    descripcion: "Chasis base perimetral con piso plano nervado de aluminio aeronáutico.",
    material: "Aleación Aluminio 6061-T6",
    masa: 26, deltaCd: 0.015, deltaAf: 0.08, potenciaSolar: 0, capacidadBat: 0,
    posMesa: new Vector3(-8.4, 0.92, -6.8),
    offsetExplosion: new Vector3(0, 0.0, 0)
  },
  {
    id: 2, faseSTEAM: "Fase E (Ingeniería)", code: "02", desprendible: false,
    archivos: [{ file: "02_jaula_antivuelco.glb", color: "#64748b", metallic: 0.88, roughness: 0.24 }],
    nombre: "Jaula Antivuelco y Arco de Seguridad",
    categoria: "02/36 • SEGURIDAD ESTRUCTURAL",
    descripcion: "Estructura tubular triangulada superior con arco de protección trasero.",
    material: "Acero Cromo-Molibdeno 4130",
    masa: 14, deltaCd: 0.008, deltaAf: 0.02, potenciaSolar: 0, capacidadBat: 0,
    posMesa: new Vector3(-6.88, 0.92, -6.8),
    offsetExplosion: new Vector3(0, 0.45, 0)
  },
  {
    id: 3, faseSTEAM: "Fase E (Ingeniería)", code: "03", desprendible: false,
    archivos: [{ file: "03_mamparos_estructurales.glb", color: "#334155", metallic: 0.80, roughness: 0.32 }],
    nombre: "Mamparos de Rigidez Torsional",
    categoria: "03/36 • REFUERZOS DE CHASIS",
    descripcion: "Mamparos transversales donde anclan las horquillas de suspensión y baterías.",
    material: "Aluminio Mecanizado CNC",
    masa: 8, deltaCd: 0.0, deltaAf: 0.0, potenciaSolar: 0, capacidadBat: 0,
    posMesa: new Vector3(-5.36, 0.92, -6.8),
    offsetExplosion: new Vector3(0, 0.28, 0)
  },
  {
    id: 36, faseSTEAM: "Fase E (Ingeniería)", code: "04", desprendible: false,
    archivos: [{ file: "36_subchasis_tubular_trasero.glb", color: "#475569", metallic: 0.85, roughness: 0.25 }],
    nombre: "Subchasis Tubular Trasero",
    categoria: "04/36 • SOPORTE TREN MOTRIZ",
    descripcion: "Bastidor auxiliar trasero que soporta el motor BLDC, inversor y difusor.",
    material: "Acero Tubular 4130",
    masa: 7.5, deltaCd: 0.002, deltaAf: 0.0, potenciaSolar: 0, capacidadBat: 0,
    posMesa: new Vector3(-3.84, 0.92, -6.8),
    offsetExplosion: new Vector3(0.45, 0.25, 0)
  },
  {
    id: 4, faseSTEAM: "Fase E (Ingeniería)", code: "05", desprendible: false, useCarbonTex: true,
    archivos: [{ file: "04_banera_habitaculo.glb", color: "#1e293b", metallic: 0.35, roughness: 0.42 }],
    nombre: "Bañera de Habitáculo Sellada",
    categoria: "05/36 • CÁPSULA DE PILOTO",
    descripcion: "Monocasco cerrado de cabina que aísla al piloto de componentes mecánicos.",
    material: "Fibra de Carbono Estructural 3K",
    masa: 10, deltaCd: -0.005, deltaAf: 0.02, potenciaSolar: 0, capacidadBat: 0,
    posMesa: new Vector3(-2.32, 0.92, -6.8),
    offsetExplosion: new Vector3(0, 0.52, 0)
  },
  {
    id: 5, faseSTEAM: "Fase E (Ingeniería)", code: "06", desprendible: false, useCarbonTex: true,
    archivos: [{ file: "05_asiento_cubo_carbono.glb", color: "#111827", metallic: 0.25, roughness: 0.55 }],
    nombre: "Asiento Cubo Ergonómico",
    categoria: "06/36 • ERGONOMÍA DE PILOTO",
    descripcion: "Asiento anatómico tipo competición con soportes laterales y reposacabezas.",
    material: "Carbono 3K y Espuma Ignífuga",
    masa: 6, deltaCd: 0.0, deltaAf: 0.0, potenciaSolar: 0, capacidadBat: 0,
    posMesa: new Vector3(-0.80, 0.92, -6.8),
    offsetExplosion: new Vector3(0.05, 0.72, 0)
  },
  {
    id: 32, faseSTEAM: "Fase E (Ingeniería)", code: "07", desprendible: false,
    archivos: [{ file: "32_arnes_seguridad_5puntos.glb", color: "#dc2626", metallic: 0.30, roughness: 0.55 }],
    nombre: "Arnés de Seguridad de 5 Puntos",
    categoria: "07/36 • RETENCIÓN DE PILOTO FIA",
    descripcion: "Cinturón de competición de 5 anclajes con hebilla central de liberación rápida.",
    material: "Poliéster Ignífugo Nomex + Aluminio",
    masa: 2.2, deltaCd: 0.0, deltaAf: 0.0, potenciaSolar: 0, capacidadBat: 0,
    posMesa: new Vector3(0.72, 0.92, -6.8),
    offsetExplosion: new Vector3(0.05, 0.95, 0)
  },
  {
    id: 6, faseSTEAM: "Fase E (Ingeniería)", code: "08", desprendible: false,
    archivos: [{ file: "06_columna_cremallera_direccion.glb", color: "#94a3b8", metallic: 0.90, roughness: 0.22 }],
    nombre: "Columna y Cremallera de Dirección",
    categoria: "08/36 • SISTEMA DE DIRECCIÓN",
    descripcion: "Eje articulado de dirección, piñón-cremallera y bieletas hacia las manguetas.",
    material: "Acero Forjado Mecanizado",
    masa: 5, deltaCd: 0.002, deltaAf: 0.0, potenciaSolar: 0, capacidadBat: 0,
    posMesa: new Vector3(2.24, 0.92, -6.8),
    offsetExplosion: new Vector3(-0.35, 0.62, 0)
  },
  {
    id: 7, faseSTEAM: "Fase E (Ingeniería)", code: "09", desprendible: false,
    archivos: [{ file: "07_volante_f1_telemetria.glb", color: "#dc2626", metallic: 0.65, roughness: 0.28 }],
    nombre: "Volante F1 con Pantalla Telemetría",
    categoria: "09/36 • MANDO DE DIRECCIÓN",
    descripcion: "Volante desmontable de liberación rápida con display digital de velocidad y carga.",
    material: "Fibra de Carbono y Alcántara",
    masa: 2, deltaCd: 0.0, deltaAf: 0.0, potenciaSolar: 0, capacidadBat: 0,
    posMesa: new Vector3(3.76, 0.92, -6.8),
    offsetExplosion: new Vector3(-0.18, 0.88, 0)
  },
  {
    id: 8, faseSTEAM: "Fase E (Ingeniería)", code: "10", desprendible: false,
    archivos: [{ file: "08_tablero_y_pedales.glb", color: "#334155", metallic: 0.75, roughness: 0.35 }],
    nombre: "Tablero de Instrumentos y Pedales",
    categoria: "10/36 • PEDALERA Y CONSOLA",
    descripcion: "Conjunto pedalera CNC (acelerador y freno regenerativo/hidráulico) y panel.",
    material: "Aluminio Anodizado + Fibra",
    masa: 3.5, deltaCd: 0.0, deltaAf: 0.0, potenciaSolar: 0, capacidadBat: 0,
    posMesa: new Vector3(5.28, 0.92, -6.8),
    offsetExplosion: new Vector3(-0.42, 0.45, 0)
  },
  {
    id: 31, faseSTEAM: "Fase T (Tecnología)", code: "11", desprendible: false,
    archivos: [{ file: "31_killswitch_emergencia.glb", color: "#ef4444", metallic: 0.55, roughness: 0.30 }],
    nombre: "Kill-Switch Corte de Emergencia",
    categoria: "11/36 • SEGURIDAD ELÉCTRICA WSC",
    descripcion: "Interruptor maestro de desconexión rápida de alta tensión accesible desde cabina.",
    material: "Policarbonato Ignífugo + Cobre",
    masa: 0.8, deltaCd: 0.001, deltaAf: 0.0, potenciaSolar: 0, capacidadBat: 0,
    posMesa: new Vector3(6.80, 0.92, -6.8),
    offsetExplosion: new Vector3(-0.22, 0.95, 0.35)
  },
  {
    id: 33, faseSTEAM: "Fase T (Tecnología)", code: "12", desprendible: false,
    archivos: [{ file: "33_modulo_telemetria_gps_imu.glb", color: "#0ea5e9", metallic: 0.78, roughness: 0.25 }],
    nombre: "Módulo Telemetría GPS RTK + IMU",
    categoria: "12/36 • ADQUISICIÓN DE DATOS CAN",
    descripcion: "Computadora de telemetría inalámbrica con GPS de alta precisión y giroscopio 9-DOF.",
    material: "Aluminio Mecanizado + PCB",
    masa: 1.2, deltaCd: 0.001, deltaAf: 0.0, potenciaSolar: 0, capacidadBat: 0,
    posMesa: new Vector3(8.32, 0.92, -6.8),
    offsetExplosion: new Vector3(-0.52, 0.75, 0)
  },

  // =========================================================================
  // FASE 2: TREN MOTRIZ, FRENOS, POTENCIA Y RODAMIENTO (13 PIEZAS — MESA FONDO)
  // =========================================================================
  {
    id: 9, fase: "Fase 2: Tren Motriz, Frenos y Energía (13)", faseSTEAM: "Fase E (Ingeniería)", code: "13", desprendible: true,
    archivos: [{ file: "09_suspension_delantera.glb", color: "#dc2626", metallic: 0.78, roughness: 0.26 }],
    nombre: "Suspensión Delantera Doble Horquilla",
    categoria: "13/36 • TREN DELANTERO",
    descripcion: "Brazos independientes tipo A-arm, manguetas y amortiguadores coilover delanteros.",
    material: "Acero Templado y Resortes",
    masa: 10, deltaCd: 0.008, deltaAf: 0.02, potenciaSolar: 0, capacidadBat: 0,
    posMesa: new Vector3(-8.85, 0.92, -4.8),
    offsetExplosion: new Vector3(-0.65, 0.15, 0)
  },
  {
    id: 10, faseSTEAM: "Fase E (Ingeniería)", code: "14", desprendible: true,
    archivos: [{ file: "10_suspension_trasera.glb", color: "#b91c1c", metallic: 0.78, roughness: 0.26 }],
    nombre: "Suspensión Trasera Independiente",
    categoria: "14/36 • TREN TRASERO",
    descripcion: "Brazos oscilantes traseros con geometría anti-squat ocultos bajo el fuselaje.",
    material: "Acero Templado y Amortiguadores",
    masa: 10, deltaCd: 0.008, deltaAf: 0.02, potenciaSolar: 0, capacidadBat: 0,
    posMesa: new Vector3(-8.85, 0.92, -3.2),
    offsetExplosion: new Vector3(0.65, 0.15, 0)
  },
  {
    id: 27, faseSTEAM: "Fase E (Ingeniería)", code: "15", desprendible: true,
    archivos: [{ file: "27_frenos_disco_delanteros.glb", color: "#cbd5e1", metallic: 0.90, roughness: 0.22 }],
    nombre: "Frenos de Disco y Calipers Delanteros",
    categoria: "15/36 • FRENADO HIDRÁULICO DEL.",
    descripcion: "Discos ventilados ultraligeros con pinzas radiales de doble pistón en eje delantero.",
    material: "Acero Inoxidable + Aluminio",
    masa: 4.2, deltaCd: 0.002, deltaAf: 0.0, potenciaSolar: 0, capacidadBat: 0,
    posMesa: new Vector3(-8.85, 0.92, -1.6),
    offsetExplosion: new Vector3(-0.45, 0.25, 0.55)
  },
  {
    id: 28, faseSTEAM: "Fase E (Ingeniería)", code: "16", desprendible: true,
    archivos: [{ file: "28_frenos_disco_traseros.glb", color: "#94a3b8", metallic: 0.90, roughness: 0.22 }],
    nombre: "Frenos de Disco y Calipers Traseros",
    categoria: "16/36 • FRENADO REGENERATIVO TRAS.",
    descripcion: "Conjunto de discos traseros acoplados al sistema de frenado regenerativo BLDC.",
    material: "Acero Inoxidable + Aluminio",
    masa: 4.0, deltaCd: 0.002, deltaAf: 0.0, potenciaSolar: 0, capacidadBat: 0,
    posMesa: new Vector3(-8.85, 0.92, 0.0),
    offsetExplosion: new Vector3(0.45, 0.25, 0.55)
  },
  {
    id: 11, faseSTEAM: "Fase T (Tecnología)", code: "17", desprendible: false,
    archivos: [{ file: "11_motor_brushless.glb", color: "#d97706", metallic: 0.88, roughness: 0.22 }],
    nombre: "Motor Brushless BLDC 4.0 kW",
    categoria: "17/36 • PROPULSIÓN ELÉCTRICA",
    descripcion: "Motor eléctrico síncrono sin escobillas (82 N·m) alojado en la bahía trasera.",
    material: "Núcleo de Cobre y Aluminio",
    masa: 16, deltaCd: 0.004, deltaAf: 0.0, potenciaSolar: 0, capacidadBat: 0,
    posMesa: new Vector3(-8.85, 0.92, 1.6),
    offsetExplosion: new Vector3(0.35, 0.55, 0)
  },
  {
    id: 25, faseSTEAM: "Fase T (Tecnología)", code: "18", desprendible: false,
    archivos: [{ file: "25_inversor_trifasico_hv.glb", color: "#f97316", metallic: 0.84, roughness: 0.24 }],
    nombre: "Inversor Trifásico de Potencia HV",
    categoria: "18/36 • CONTROLADOR DE MOTOR",
    descripcion: "Controlador sinusoidal FOC de alta eficiencia (98.5%) con etapas MOSFET SiC.",
    material: "Aluminio Disipador + SiC",
    masa: 4.8, deltaCd: 0.0, deltaAf: 0.0, potenciaSolar: 0, capacidadBat: 0,
    posMesa: new Vector3(-8.85, 0.92, 3.2),
    offsetExplosion: new Vector3(0.35, 0.65, -0.35)
  },
  {
    id: 26, faseSTEAM: "Fase T (Tecnología)", code: "19", desprendible: false,
    archivos: [{ file: "26_refrigeracion_liquida.glb", color: "#38bdf8", metallic: 0.85, roughness: 0.25 }],
    nombre: "Radiador y Bomba Refrigeración Líquida",
    categoria: "19/36 • GESTIÓN TÉRMICA",
    descripcion: "Intercambiador de calor de aluminio, bomba brushless y circuito refrigerante.",
    material: "Aluminio Soldado + Silicona",
    masa: 3.4, deltaCd: 0.003, deltaAf: 0.0, potenciaSolar: 0, capacidadBat: 0,
    posMesa: new Vector3(-8.85, 0.92, 4.8),
    offsetExplosion: new Vector3(0.75, 0.45, 0)
  },
  {
    id: 12, faseSTEAM: "Fase T (Tecnología)", code: "20", desprendible: false,
    archivos: [{ file: "12_baterias_lifepo4.glb", color: "#eab308", metallic: 0.75, roughness: 0.28 }],
    nombre: "Banco de Baterías LiFePO4 (5.2 kWh)",
    categoria: "20/36 • ALMACENAMIENTO PRINCIPAL",
    descripcion: "Pack modular LiFePO4 (96V nominal) de alta densidad energética y BMS integrado.",
    material: "Celdas LiFePO4",
    masa: 42, deltaCd: 0.0, deltaAf: 0.0, potenciaSolar: 0, capacidadBat: 5.2,
    posMesa: new Vector3(-7.85, 0.92, -4.8),
    offsetExplosion: new Vector3(0.15, 0.65, 0)
  },
  {
    id: 29, faseSTEAM: "Fase T (Tecnología)", code: "21", desprendible: false,
    archivos: [{ file: "29_bateria_auxiliar_12v.glb", color: "#22c55e", metallic: 0.65, roughness: 0.30 }],
    nombre: "Batería Auxiliar 12V (Telemetría/BMS)",
    categoria: "21/36 • RED DE BAJA TENSIÓN",
    descripcion: "Batería independiente de 12V para alimentar ECU, telemetría, luces y contactores.",
    material: "LiFePO4 4S1P",
    masa: 2.1, deltaCd: 0.0, deltaAf: 0.0, potenciaSolar: 0, capacidadBat: 0.3,
    posMesa: new Vector3(-7.85, 0.92, -3.4),
    offsetExplosion: new Vector3(0.15, 0.65, 0.45)
  },
  {
    id: 30, faseSTEAM: "Fase T (Tecnología)", code: "22", desprendible: false,
    archivos: [{ file: "30_caja_fusibles_hv_contactores.glb", color: "#f59e0b", metallic: 0.75, roughness: 0.28 }],
    nombre: "Caja de Contactores HV y Fusibles",
    categoria: "22/36 • PROTECCIÓN DE ALTA TENSIÓN",
    descripcion: "Relés principales de potencia, precarga y fusible ultrarrápido de 150A.",
    material: "Poliamida + Contactos Plata",
    masa: 1.9, deltaCd: 0.0, deltaAf: 0.0, potenciaSolar: 0, capacidadBat: 0,
    posMesa: new Vector3(-7.85, 0.92, -2.0),
    offsetExplosion: new Vector3(0.35, 0.65, 0.45)
  },
  {
    id: 13, faseSTEAM: "Fase S (Ciencia)", code: "23", desprendible: false,
    archivos: [{ file: "13_controlador_mppt.glb", color: "#0284c7", metallic: 0.82, roughness: 0.24 }],
    nombre: "Controlador Solar MPPT con Disipador",
    categoria: "23/36 • GESTIÓN FOTOVOLTAICA",
    descripcion: "Seguidor del punto de máxima potencia solar (97% efic.) con refrigeración pasiva.",
    material: "Electrónica de Potencia + Aluminio",
    masa: 4.5, deltaCd: 0.002, deltaAf: 0.0, potenciaSolar: 0, capacidadBat: 0,
    posMesa: new Vector3(-7.85, 0.92, -0.6),
    offsetExplosion: new Vector3(-0.35, 0.65, 0)
  },
  {
    id: 14, faseSTEAM: "Fase E (Ingeniería)", code: "24", desprendible: true, ruedaPos: "FL",
    archivos: [
      { file: "14_rueda_del_izq_caucho.glb", color: "#141619", metallic: 0.08, roughness: 0.78 },
      { file: "14_rueda_del_izq_rin.glb",    color: "#d4af37", metallic: 0.92, roughness: 0.20 }
    ],
    nombre: "Rueda Delantera Izquierda",
    categoria: "24/36 • RODAMIENTO DELANTERO IZQ.",
    descripcion: "Neumático slick de baja rodadura con rin dorado UPV de 7 radios.",
    material: "Caucho + Rin Aleación Dorada",
    masa: 7, deltaCd: 0.012, deltaAf: 0.04, potenciaSolar: 0, capacidadBat: 0,
    posMesa: new Vector3(-7.85, 0.92, 0.8),
    offsetExplosion: new Vector3(-0.3, 0, 0.85)
  },
  {
    id: 15, faseSTEAM: "Fase E (Ingeniería)", code: "25", desprendible: true, ruedaPos: "FR",
    archivos: [
      { file: "15_rueda_del_der_caucho.glb", color: "#141619", metallic: 0.08, roughness: 0.78 },
      { file: "15_rueda_del_der_rin.glb",    color: "#d4af37", metallic: 0.92, roughness: 0.20 }
    ],
    nombre: "Rueda Delantera Derecha",
    categoria: "25/36 • RODAMIENTO DELANTERO DER.",
    descripcion: "Conjunto rueda-freno delantero derecho equilibrado dinámicamente.",
    material: "Caucho + Rin Aleación Dorada",
    masa: 7, deltaCd: 0.012, deltaAf: 0.04, potenciaSolar: 0, capacidadBat: 0,
    posMesa: new Vector3(-7.85, 0.92, 2.2),
    offsetExplosion: new Vector3(-0.3, 0, -0.85)
  },
  {
    id: 16, faseSTEAM: "Fase E (Ingeniería)", code: "26", desprendible: true, ruedaPos: "RL",
    archivos: [
      { file: "16_rueda_tras_izq_caucho.glb", color: "#141619", metallic: 0.08, roughness: 0.78 },
      { file: "16_rueda_tras_izq_rin.glb",    color: "#d4af37", metallic: 0.92, roughness: 0.20 }
    ],
    nombre: "Rueda Trasera Izquierda (Tracción)",
    categoria: "26/36 • RODAMIENTO TRASERO IZQ.",
    descripcion: "Rueda motriz trasera izquierda con freno regenerativo.",
    material: "Caucho + Rin Aleación Dorada",
    masa: 8, deltaCd: 0.012, deltaAf: 0.04, potenciaSolar: 0, capacidadBat: 0,
    posMesa: new Vector3(-7.85, 0.92, 3.6),
    offsetExplosion: new Vector3(0.3, 0, 0.85)
  },
  {
    id: 17, faseSTEAM: "Fase E (Ingeniería)", code: "27", desprendible: true, ruedaPos: "RR",
    archivos: [
      { file: "17_rueda_tras_der_caucho.glb", color: "#141619", metallic: 0.08, roughness: 0.78 },
      { file: "17_rueda_tras_der_rin.glb",    color: "#d4af37", metallic: 0.92, roughness: 0.20 }
    ],
    nombre: "Rueda Trasera Derecha (Tracción)",
    categoria: "27/36 • RODAMIENTO TRASERO DER.",
    descripcion: "Rueda motriz trasera derecha con disco ventilado.",
    material: "Caucho + Rin Aleación Dorada",
    masa: 8, deltaCd: 0.012, deltaAf: 0.04, potenciaSolar: 0, capacidadBat: 0,
    posMesa: new Vector3(-7.85, 0.92, 5.0),
    offsetExplosion: new Vector3(0.3, 0, -0.85)
  },

  // =========================================================================
  // FASE 3: CARROCERÍA, PANELES SOLARES Y AERODINÁMICA (9 PIEZAS — MESA SUR)
  // =========================================================================
  {
    id: 18, fase: "Fase 3: Carrocería, Solar y Exteriores (9)", faseSTEAM: "Fase A (Arte)", code: "28", desprendible: false, paintableBody: true,
    archivos: [{ file: "18_carroceria_catamaran.glb", color: "#0b4f8a", metallic: 0.72, roughness: 0.16 }],
    nombre: "Carrocería Monocasco Catamarán",
    categoria: "28/36 • FUSELAJE AERODINÁMICO",
    descripcion: "Fuselaje azul institucional UPV con apertura de habitáculo y laca Clear Coat.",
    material: "Fibra de Carbono Prepreg Pintada",
    masa: 18, deltaCd: -0.045, deltaAf: 0.12, potenciaSolar: 0, capacidadBat: 0,
    posMesa: new Vector3(-7.8, 0.92, 6.8),
    offsetExplosion: new Vector3(0, 1.25, 0)
  },
  {
    id: 19, faseSTEAM: "Fase A (Arte)", code: "29", desprendible: true,
    archivos: [{ file: "19_cupula_cabina_canopy.glb", color: "#bae6fd", metallic: 0.10, roughness: 0.04, alpha: 0.34 }],
    nombre: "Cúpula Transparente (Canopy)",
    categoria: "29/36 • VISIBILIDAD Y FLUJO LAMINAR",
    descripcion: "Burbuja óptica cristalina ajustada al marco del habitáculo.",
    material: "Policarbonato Óptico UV",
    masa: 4.5, deltaCd: -0.025, deltaAf: 0.02, potenciaSolar: 0, capacidadBat: 0,
    posMesa: new Vector3(-5.8, 0.92, 6.8),
    offsetExplosion: new Vector3(-0.25, 1.85, 0)
  },
  {
    id: 20, faseSTEAM: "Fase S (Ciencia)", code: "30", desprendible: true, useSolarTex: true,
    archivos: [
      { file: "20_paneles_solares_silicio.glb", color: "#0a192f", metallic: 0.65, roughness: 0.12 },
      { file: "20_paneles_solares_busbars.glb", color: "#e2e8f0", metallic: 0.95, roughness: 0.15 }
    ],
    nombre: "Paneles Solares Curvos Monocristalinos",
    categoria: "30/36 • CAPTACIÓN PRINCIPAL (4 m²)",
    descripcion: "Celdas monocristalinas (23.8% efic.) adaptadas a la curvatura del fuselaje.",
    material: "Silicio Monocristalino Curvo",
    masa: 11, deltaCd: -0.008, deltaAf: 0.01, potenciaSolar: 950, capacidadBat: 0,
    posMesa: new Vector3(-3.8, 0.92, 6.8),
    offsetExplosion: new Vector3(0.15, 1.70, 0)
  },
  {
    id: 34, faseSTEAM: "Fase S (Ciencia)", code: "31", desprendible: true, useSolarTex: true,
    archivos: [{ file: "34_panel_solar_nariz_aux.glb", color: "#0f172a", metallic: 0.70, roughness: 0.14 }],
    nombre: "Arreglo Solar Auxiliar de Nariz",
    categoria: "31/36 • CAPTACIÓN FRONTAL (+120 W)",
    descripcion: "Módulo fotovoltaico frontal encapsulado en ETFE antirreflejante.",
    material: "Celdas SunPower Maxeon Gen III",
    masa: 1.8, deltaCd: -0.002, deltaAf: 0.0, potenciaSolar: 120, capacidadBat: 0,
    posMesa: new Vector3(-1.8, 0.92, 6.8),
    offsetExplosion: new Vector3(-0.65, 1.35, 0)
  },
  {
    id: 21, faseSTEAM: "Fase A (Arte)", code: "32", desprendible: true, useCarbonTex: true,
    archivos: [{ file: "21_aleron_trasero_naca.glb", color: "#1e293b", metallic: 0.55, roughness: 0.25 }],
    nombre: "Alerón Trasero Perfil NACA",
    categoria: "32/36 • CARGA AERODINÁMICA",
    descripcion: "Ala trasera con soportes cuello de cisne para máxima estabilidad a alta velocidad.",
    material: "Compuesto de Carbono 3K",
    masa: 3.5, deltaCd: 0.022, deltaAf: 0.03, potenciaSolar: 0, capacidadBat: 0,
    posMesa: new Vector3(0.2, 0.92, 6.8),
    offsetExplosion: new Vector3(0.85, 1.45, 0)
  },
  {
    id: 35, faseSTEAM: "Fase S (Ciencia)", code: "33", desprendible: true, useSolarTex: true,
    archivos: [{ file: "35_panel_solar_aleron.glb", color: "#0f172a", metallic: 0.70, roughness: 0.14 }],
    nombre: "Panel Solar Integrado en Alerón",
    categoria: "33/36 • CAPTACIÓN TRASERA (+95 W)",
    descripcion: "Celdas fotovoltaicas laminadas sobre el extrados del ala trasera NACA.",
    material: "Silicio Monocristalino Ultrafino",
    masa: 1.4, deltaCd: 0.001, deltaAf: 0.0, potenciaSolar: 95, capacidadBat: 0,
    posMesa: new Vector3(2.2, 0.92, 6.8),
    offsetExplosion: new Vector3(0.85, 1.78, 0)
  },
  {
    id: 22, faseSTEAM: "Fase A (Arte)", code: "34", desprendible: true, useCarbonTex: true,
    archivos: [{ file: "22_difusor_venturi.glb", color: "#1e293b", metallic: 0.55, roughness: 0.28 }],
    nombre: "Difusor Venturi Inferior",
    categoria: "34/36 • EFECTO SUELO",
    descripcion: "Canalizadores aerodinámicos traseros que aceleran el flujo bajo el piso plano.",
    material: "Fibra de Carbono 3K",
    masa: 3, deltaCd: -0.008, deltaAf: 0.01, potenciaSolar: 0, capacidadBat: 0,
    posMesa: new Vector3(4.2, 0.92, 6.8),
    offsetExplosion: new Vector3(0.75, 0.35, 0)
  },
  {
    id: 23, faseSTEAM: "Fase A (Arte)", code: "35", desprendible: true, paintableBody: true,
    archivos: [{ file: "23_carenados_ruedas.glb", color: "#0d5c9e", metallic: 0.70, roughness: 0.18 }],
    nombre: "Carenados Aerodinámicos de Ruedas",
    categoria: "35/36 • REDUCCIÓN DE ARRASTRE",
    descripcion: "4 guardabarros perfilados que reducen drásticamente el arrastre de los neumáticos.",
    material: "Compuesto Ligero Pintado",
    masa: 5, deltaCd: -0.032, deltaAf: -0.06, potenciaSolar: 0, capacidadBat: 0,
    posMesa: new Vector3(6.2, 0.92, 6.8),
    offsetExplosion: new Vector3(-0.25, 0.85, 0)
  },
  {
    id: 24, faseSTEAM: "Fase E (Ingeniería)", code: "36", desprendible: true,
    archivos: [{ file: "24_espejos_faros_pitot.glb", color: "#f8fafc", metallic: 0.85, roughness: 0.16 }],
    nombre: "Espejos Bala, Faros LED y Tubo Pitot",
    categoria: "36/36 • ÓPTICA Y SENSORES",
    descripcion: "Retrovisores aerodinámicos, proyectores LED y tubo Pitot frontal de velocidad.",
    material: "Aluminio Anodizado + LED",
    masa: 2, deltaCd: 0.006, deltaAf: 0.01, potenciaSolar: 0, capacidadBat: 0,
    posMesa: new Vector3(8.2, 0.92, 6.8),
    offsetExplosion: new Vector3(-0.55, 0.95, 0)
  }
];

const CAR_SCALE = 1.28;

function getMesaLocalPos(cfg) {
  return new Vector3(
    cfg.posMesa.x / CAR_SCALE,
    0.86 / CAR_SCALE,
    cfg.posMesa.z / CAR_SCALE
  );
}

// Variantes reales (diferentes características físicas y modelos GLB para la misma función)
const PIEZAS_VARIANTES = {
  11: [
    {
      label: "Estándar BLDC 4.0 kW",
      nombre: "Motor Brushless BLDC 4.0 kW",
      descripcion: "Motor eléctrico síncrono balanceado (82 N·m) para crucero y aceleración.",
      material: "Núcleo de Cobre y Aluminio",
      masa: 16, deltaCd: 0.004, deltaAf: 0.0, potenciaSolar: 0, capacidadBat: 0,
      maxTorque: 82, maxMotorPower: 4000,
      archivos: [{ file: "11_motor_brushless.glb", color: "#d97706", metallic: 0.88, roughness: 0.22 }]
    },
    {
      label: "Eco-Maratón 2.8 kW (Ligero)",
      nombre: "Motor Eco-Maratón 2.8 kW Ultraligero",
      descripcion: "Estator axial ultraligero optimizado para máxima autonomía solar y mínimo consumo.",
      material: "Imanes NdFeB + Carcasa Magnesio",
      masa: 10.5, deltaCd: 0.002, deltaAf: 0.0, potenciaSolar: 0, capacidadBat: 0,
      maxTorque: 64, maxMotorPower: 2800,
      archivos: [{ file: "11b_motor_eco_ligero.glb", color: "#10b981", metallic: 0.84, roughness: 0.24 }]
    },
    {
      label: "Racing Dual-Core 6.5 kW (Pro)",
      nombre: "Motor Racing Dual-Core 6.5 kW Alto Torque",
      descripcion: "Doble núcleo con disipador radial (118 N·m) para máxima velocidad punta y reprise.",
      material: "Cobre OFHC + Aluminio CNC",
      masa: 21.5, deltaCd: 0.006, deltaAf: 0.0, potenciaSolar: 0, capacidadBat: 0,
      maxTorque: 118, maxMotorPower: 6500,
      archivos: [{ file: "11c_motor_racing_pro.glb", color: "#ef4444", metallic: 0.90, roughness: 0.18 }]
    }
  ],
  12: [
    {
      label: "LiFePO4 5.2 kWh (Estándar)",
      nombre: "Banco de Baterías LiFePO4 (5.2 kWh)",
      descripcion: "Pack modular LiFePO4 (96V nominal) de gran estabilidad térmica y larga vida útil.",
      material: "Celdas LiFePO4",
      masa: 42, deltaCd: 0.0, deltaAf: 0.0, potenciaSolar: 0, capacidadBat: 5.2,
      archivos: [{ file: "12_baterias_lifepo4.glb", color: "#eab308", metallic: 0.75, roughness: 0.28 }]
    },
    {
      label: "Li-Ion NMC 3.8 kWh (Sprint Ligera)",
      nombre: "Pack Baterías NMC Sprint (3.8 kWh)",
      descripcion: "Pack compacto 14 kg más ligero para pruebas de aceleración y circuitos cortos.",
      material: "Celdas Li-Ion NMC 21700",
      masa: 28, deltaCd: 0.0, deltaAf: 0.0, potenciaSolar: 0, capacidadBat: 3.8,
      archivos: [{ file: "12b_baterias_sprint_ligera.glb", color: "#38bdf8", metallic: 0.78, roughness: 0.25 }]
    },
    {
      label: "Estado Sólido 7.4 kWh (Endurance)",
      nombre: "Banco Estado Sólido Endurance (7.4 kWh)",
      descripcion: "Alta densidad energética (+42% capacidad) para etapas largas sin sol directo.",
      material: "Celdas Estado Sólido + Carcasa Kevlar",
      masa: 48, deltaCd: 0.0, deltaAf: 0.0, potenciaSolar: 0, capacidadBat: 7.4,
      archivos: [{ file: "12c_baterias_endurance_pro.glb", color: "#a855f7", metallic: 0.80, roughness: 0.22 }]
    }
  ],
  20: [
    {
      label: "Silicio Monocristalino 950 W",
      nombre: "Paneles Solares Curvos Monocristalinos",
      descripcion: "Celdas monocristalinas (23.8% efic.) adaptadas a la curvatura del fuselaje.",
      material: "Silicio Monocristalino Curvo",
      masa: 11, deltaCd: -0.008, deltaAf: 0.01, potenciaSolar: 950, capacidadBat: 0,
      useSolarTex: true,
      archivos: [
        { file: "20_paneles_solares_silicio.glb", color: "#0a192f", metallic: 0.65, roughness: 0.12 },
        { file: "20_paneles_solares_busbars.glb", color: "#e2e8f0", metallic: 0.95, roughness: 0.15 }
      ]
    },
    {
      label: "Perovskita Tandem 1220 W (Alta Efic.)",
      nombre: "Paneles Perovskita Tandem (1220 W)",
      descripcion: "Doble unión silicio-perovskita (29.5% eficiencia) de máxima captación fotovoltaica.",
      material: "Silicio + Perovskita Encapsulada",
      masa: 12.8, deltaCd: -0.005, deltaAf: 0.01, potenciaSolar: 1220, capacidadBat: 0,
      useSolarTex: true,
      archivos: [{ file: "20b_paneles_perovskita.glb", color: "#1e1b4b", metallic: 0.78, roughness: 0.10 }]
    },
    {
      label: "Flexible Ultraligero 780 W (-4.5 kg)",
      nombre: "Paneles Solares Flexibles Ultraligeros",
      descripcion: "Lámina fotovoltaica ultra delgada que reduce peso y mejora el flujo laminar.",
      material: "Película Delgada ETFE Flexible",
      masa: 6.5, deltaCd: -0.013, deltaAf: 0.0, potenciaSolar: 780, capacidadBat: 0,
      useSolarTex: true,
      archivos: [{ file: "20c_paneles_ultraligeros.glb", color: "#0f172a", metallic: 0.58, roughness: 0.16 }]
    }
  ],
  21: [
    {
      label: "Perfil NACA Balanceado",
      nombre: "Alerón Trasero Perfil NACA",
      descripcion: "Ala trasera con soportes cuello de cisne para equilibrio entre agarre y arrastre.",
      material: "Compuesto de Carbono 3K",
      masa: 3.5, deltaCd: 0.022, deltaAf: 0.03, potenciaSolar: 0, capacidadBat: 0,
      useCarbonTex: true,
      archivos: [{ file: "21_aleron_trasero_naca.glb", color: "#1e293b", metallic: 0.55, roughness: 0.25 }]
    },
    {
      label: "Drag-Zero Baja Resistencia",
      nombre: "Alerón Drag-Zero Baja Resistencia",
      descripcion: "Perfil plano minimalista que recorta drásticamente el arrastre aerodinámico.",
      material: "Carbono Ultraligero UD",
      masa: 2.1, deltaCd: 0.006, deltaAf: 0.01, potenciaSolar: 0, capacidadBat: 0,
      useCarbonTex: true,
      archivos: [{ file: "21b_aleron_bajo_drag.glb", color: "#0ea5e9", metallic: 0.72, roughness: 0.20 }]
    },
    {
      label: "Doble Plano GT Alta Carga",
      nombre: "Alerón Doble Plano GT Alta Carga",
      descripcion: "Biplano aerodinámico de competición con endplates largos para curvas rápidas.",
      material: "Fibra de Carbono Prepreg + Titanio",
      masa: 5.2, deltaCd: 0.038, deltaAf: 0.05, potenciaSolar: 0, capacidadBat: 0,
      useCarbonTex: true,
      archivos: [{ file: "21c_aleron_doble_gt.glb", color: "#dc2626", metallic: 0.68, roughness: 0.22 }]
    }
  ],
  22: [
    {
      label: "Venturi Estándar 3K",
      nombre: "Difusor Venturi Inferior",
      descripcion: "Canalizadores traseros que aceleran el flujo bajo el piso plano.",
      material: "Fibra de Carbono 3K",
      masa: 3.0, deltaCd: -0.008, deltaAf: 0.01, potenciaSolar: 0, capacidadBat: 0,
      useCarbonTex: true,
      archivos: [{ file: "22_difusor_venturi.glb", color: "#1e293b", metallic: 0.55, roughness: 0.28 }]
    },
    {
      label: "Venturi Racing 6 Aletas",
      nombre: "Difusor Racing 6 Aletas Venturi",
      descripcion: "Extracción agresiva de baja presión con 6 canales profundos de efecto suelo.",
      material: "Carbono Autoclave + Kevlar",
      masa: 4.1, deltaCd: -0.018, deltaAf: 0.01, potenciaSolar: 0, capacidadBat: 0,
      useCarbonTex: true,
      archivos: [{ file: "22b_difusor_racing_6aletas.glb", color: "#f97316", metallic: 0.65, roughness: 0.24 }]
    },
    {
      label: "Minimalista Ultraligero",
      nombre: "Difusor Minimalista Ultraligero",
      descripcion: "Diseño simplificado de bajo peso ideal para configuración Eco-Maratón.",
      material: "Compuesto Polímero-Carbono",
      masa: 1.8, deltaCd: -0.003, deltaAf: 0.0, potenciaSolar: 0, capacidadBat: 0,
      archivos: [{ file: "22c_difusor_minimalista.glb", color: "#475569", metallic: 0.70, roughness: 0.30 }]
    }
  ],
  25: [
    {
      label: "FOC Trifásico Estándar (98.5%)",
      nombre: "Inversor Trifásico de Potencia HV",
      descripcion: "Controlador sinusoidal FOC balanceado con etapas MOSFET SiC.",
      material: "Aluminio Disipador + SiC",
      masa: 4.8, deltaCd: 0.0, deltaAf: 0.0, potenciaSolar: 0, capacidadBat: 0,
      inverterEfficiency: 0.96,
      archivos: [{ file: "25_inversor_trifasico_hv.glb", color: "#f97316", metallic: 0.84, roughness: 0.24 }]
    },
    {
      label: "SiC Ultracompacto Racing (99.1%)",
      nombre: "Inversor SiC Ultracompacto Racing",
      descripcion: "Módulo de carburo de silicio de ultra baja pérdida y peso reducido.",
      material: "Aluminio Aeroespacial + SiC Gen4",
      masa: 3.1, deltaCd: 0.0, deltaAf: 0.0, potenciaSolar: 0, capacidadBat: 0,
      inverterEfficiency: 0.99,
      archivos: [{ file: "25b_inversor_sic_racing.glb", color: "#06b6d4", metallic: 0.88, roughness: 0.20 }]
    },
    {
      label: "Dual-Channel Redundante",
      nombre: "Inversor Dual-Channel Redundante",
      descripcion: "Doble etapa de potencia con redundancia térmica para clima extremo.",
      material: "Aluminio Fundido + Cobre",
      masa: 6.2, deltaCd: 0.0, deltaAf: 0.0, potenciaSolar: 0, capacidadBat: 0,
      inverterEfficiency: 0.975,
      archivos: [{ file: "25c_inversor_dual_pro.glb", color: "#eab308", metallic: 0.86, roughness: 0.22 }]
    }
  ],
  26: [
    {
      label: "Radiador Líquido Estándar",
      nombre: "Radiador y Bomba Refrigeración Líquida",
      descripcion: "Intercambiador de aluminio y bomba brushless para control térmico estable.",
      material: "Aluminio Soldado + Silicona",
      masa: 3.4, deltaCd: 0.003, deltaAf: 0.0, potenciaSolar: 0, capacidadBat: 0,
      motorThermalResistance: 0.42,
      archivos: [{ file: "26_refrigeracion_liquida.glb", color: "#38bdf8", metallic: 0.85, roughness: 0.25 }]
    },
    {
      label: "Doble Núcleo Turbofan (Máx. Frío)",
      nombre: "Radiador Doble Núcleo Turbofan",
      descripcion: "Doble ventilador forzado que mantiene el motor frío incluso en modo Racing.",
      material: "Aluminio Doble Paso + Ventiladores",
      masa: 4.9, deltaCd: 0.005, deltaAf: 0.0, potenciaSolar: 0, capacidadBat: 0,
      motorThermalResistance: 0.26,
      archivos: [{ file: "26b_refrigeracion_doble_nucleo.glb", color: "#0284c7", metallic: 0.88, roughness: 0.20 }]
    },
    {
      label: "Disipador Pasivo Aero-Fin (Ligero)",
      nombre: "Disipador Pasivo Aero-Fin Ultraligero",
      descripcion: "Sin bomba ni líquido: disipación pasiva por flujo de aire (-1.5 kg).",
      material: "Aluminio Extruido Aleteado",
      masa: 1.9, deltaCd: 0.001, deltaAf: 0.0, potenciaSolar: 0, capacidadBat: 0,
      motorThermalResistance: 0.62,
      archivos: [{ file: "26c_refrigeracion_pasiva.glb", color: "#94a3b8", metallic: 0.90, roughness: 0.22 }]
    }
  ],
  27: [
    {
      label: "Acero Ventilado Estándar",
      nombre: "Frenos de Disco y Calipers Delanteros",
      descripcion: "Discos ventilados ultraligeros con pinzas radiales de doble pistón.",
      material: "Acero Inoxidable + Aluminio",
      masa: 4.2, deltaCd: 0.002, deltaAf: 0.0, potenciaSolar: 0, capacidadBat: 0,
      archivos: [{ file: "27_frenos_disco_delanteros.glb", color: "#cbd5e1", metallic: 0.90, roughness: 0.22 }]
    },
    {
      label: "Carbocerámicos Pro (-1.8 kg)",
      nombre: "Frenos Carbocerámicos Delanteros Pro",
      descripcion: "Discos carbono-cerámicos con pinzas doradas de alta disipación térmica.",
      material: "Matriz Carbocerámica + Titanio",
      masa: 2.4, deltaCd: 0.001, deltaAf: 0.0, potenciaSolar: 0, capacidadBat: 0,
      archivos: [{ file: "27b_frenos_del_carboceramicos.glb", color: "#facc15", metallic: 0.85, roughness: 0.20 }]
    }
  ],
  28: [
    {
      label: "Acero Regenerativo Estándar",
      nombre: "Frenos de Disco y Calipers Traseros",
      descripcion: "Discos traseros acoplados al sistema de frenado regenerativo BLDC.",
      material: "Acero Inoxidable + Aluminio",
      masa: 4.0, deltaCd: 0.002, deltaAf: 0.0, potenciaSolar: 0, capacidadBat: 0,
      archivos: [{ file: "28_frenos_disco_traseros.glb", color: "#94a3b8", metallic: 0.90, roughness: 0.22 }]
    },
    {
      label: "Carbocerámicos Perforados (-1.8 kg)",
      nombre: "Frenos Carbocerámicos Traseros Pro",
      descripcion: "Menor inercia rotacional trasera y resistencia total al fading.",
      material: "Matriz Carbocerámica + Aluminio",
      masa: 2.2, deltaCd: 0.001, deltaAf: 0.0, potenciaSolar: 0, capacidadBat: 0,
      archivos: [{ file: "28b_frenos_tras_carboceramicos.glb", color: "#facc15", metallic: 0.85, roughness: 0.20 }]
    }
  ],
  34: [
    {
      label: "Maxeon Estándar (+120 W)",
      nombre: "Arreglo Solar Auxiliar de Nariz",
      descripcion: "Módulo fotovoltaico frontal encapsulado en ETFE antirreflejante.",
      material: "Celdas SunPower Maxeon Gen III",
      masa: 1.8, deltaCd: -0.002, deltaAf: 0.0, potenciaSolar: 120, capacidadBat: 0,
      useSolarTex: true,
      archivos: [{ file: "34_panel_solar_nariz_aux.glb", color: "#0f172a", metallic: 0.70, roughness: 0.14 }]
    },
    {
      label: "GaAs Aeroespacial (+190 W)",
      nombre: "Panel Solar Nariz GaAs Triple Unión",
      descripcion: "Arseniuro de Galio de grado satelital (33% efic.) con +70 W adicionales.",
      material: "GaAs Triple Unión Aeroespacial",
      masa: 1.5, deltaCd: -0.003, deltaAf: 0.0, potenciaSolar: 190, capacidadBat: 0,
      useSolarTex: true,
      archivos: [{ file: "34b_panel_nariz_gaas.glb", color: "#312e81", metallic: 0.82, roughness: 0.10 }]
    }
  ],
  35: [
    {
      label: "Monocristalino (+95 W)",
      nombre: "Panel Solar Integrado en Alerón",
      descripcion: "Celdas fotovoltaicas laminadas sobre el extrados del ala trasera.",
      material: "Silicio Monocristalino Ultrafino",
      masa: 1.4, deltaCd: 0.001, deltaAf: 0.0, potenciaSolar: 95, capacidadBat: 0,
      useSolarTex: true,
      archivos: [{ file: "35_panel_solar_aleron.glb", color: "#0f172a", metallic: 0.70, roughness: 0.14 }]
    },
    {
      label: "GaAs Alta Densidad (+155 W)",
      nombre: "Panel Solar Alerón GaAs Alta Densidad",
      descripcion: "Mayor superficie activa con celdas de triple unión grado espacial.",
      material: "GaAs Triple Unión + ETFE",
      masa: 1.2, deltaCd: 0.001, deltaAf: 0.0, potenciaSolar: 155, capacidadBat: 0,
      useSolarTex: true,
      archivos: [{ file: "35b_panel_aleron_gaas.glb", color: "#312e81", metallic: 0.82, roughness: 0.10 }]
    }
  ]
};

// Variantes para las 4 ruedas (Slick Rin Dorado, Aero-Disc Carbono, Racing Rin Rojo)
[
  { id: 14, base: "14_rueda_del_izq", aero: "14b_rueda_fl_aerodisc.glb", titulo: "Rueda Delantera Izquierda", masaBase: 7 },
  { id: 15, base: "15_rueda_del_der", aero: "15b_rueda_fr_aerodisc.glb", titulo: "Rueda Delantera Derecha", masaBase: 7 },
  { id: 16, base: "16_rueda_tras_izq", aero: "16b_rueda_rl_aerodisc.glb", titulo: "Rueda Trasera Izquierda", masaBase: 8 },
  { id: 17, base: "17_rueda_tras_der", aero: "17b_rueda_rr_aerodisc.glb", titulo: "Rueda Trasera Derecha", masaBase: 8 }
].forEach((w) => {
  PIEZAS_VARIANTES[w.id] = [
    {
      label: "Slick Solar Rin Dorado UPV",
      nombre: w.titulo + " (Rin Dorado)",
      descripcion: "Neumático slick de baja rodadura con rin dorado UPV de 7 radios.",
      material: "Caucho Solar + Rin Aleación Dorada",
      masa: w.masaBase, deltaCd: 0.012, deltaAf: 0.04, potenciaSolar: 0, capacidadBat: 0,
      archivos: [
        { file: `${w.base}_caucho.glb`, color: "#141619", metallic: 0.08, roughness: 0.78 },
        { file: `${w.base}_rin.glb`,    color: "#d4af37", metallic: 0.92, roughness: 0.20 }
      ]
    },
    {
      label: "Aero-Disc Carbono (-0.008 Cd)",
      nombre: w.titulo + " (Aero-Disc Carbono)",
      descripcion: "Tapa aerodinámica cerrada de carbono que elimina turbulencia en los radios.",
      material: "Caucho Baja Rodadura + Tapa Carbono",
      masa: w.masaBase - 0.7, deltaCd: 0.004, deltaAf: 0.03, potenciaSolar: 0, capacidadBat: 0,
      archivos: [
        { file: `${w.base}_caucho.glb`, color: "#111317", metallic: 0.08, roughness: 0.76 },
        { file: `${w.base}_rin.glb`,    color: "#1e293b", metallic: 0.80, roughness: 0.25 },
        { file: w.aero,                 color: "#0f172a", metallic: 0.65, roughness: 0.22 }
      ]
    },
    {
      label: "Racing Grip Pro (Rin Rojo)",
      nombre: w.titulo + " (Racing Grip Pro)",
      descripcion: "Compuesto blando de máximo agarre lateral con rin forjado rojo anodizado.",
      material: "Caucho Racing + Aluminio Forjado",
      masa: w.masaBase + 0.5, deltaCd: 0.014, deltaAf: 0.04, potenciaSolar: 0, capacidadBat: 0,
      archivos: [
        { file: `${w.base}_caucho.glb`, color: "#0a0a0c", metallic: 0.05, roughness: 0.85 },
        { file: `${w.base}_rin.glb`,    color: "#dc2626", metallic: 0.90, roughness: 0.18 }
      ]
    }
  ];
});


// Variantes adicionales (.glb) para catálogo completo de ingeniería F1 Solar
PIEZAS_VARIANTES[1] = [
  {
    label: "Chasis Aluminio 6061 (Estándar)",
    nombre: "Bastidor Inferior y Piso Nervado",
    descripcion: "Estructura base de aleación de aluminio 6061-T6 con nervaduras longitudinales.",
    material: "Aluminio 6061-T6",
    masa: 32, deltaCd: 0.0, deltaAf: 0.0, potenciaSolar: 0, capacidadBat: 0,
    archivos: [{ file: "01_bastidor_inferior.glb", color: "#475569", metallic: 0.78, roughness: 0.34 }]
  },
  {
    label: "Monocasco Carbono Ultraligero (-12 kg)",
    nombre: "Bastidor Monocasco Fibra de Carbono F1",
    descripcion: "Piso monocasco de carbono prepreg con canales de efecto suelo y 12 kg menos de masa.",
    material: "Fibra de Carbono Prepreg 3K",
    masa: 20, deltaCd: -0.006, deltaAf: 0.0, potenciaSolar: 0, capacidadBat: 0,
    useCarbonTex: true,
    archivos: [{ file: "01b_bastidor_carbono_monocasco.glb", color: "#111827", metallic: 0.55, roughness: 0.22 }]
  },
  {
    label: "Tubular Titanio Pro (Alta Rigidez)",
    nombre: "Bastidor Híbrido Titanio Grado 5",
    descripcion: "Chasis reforzado en titanio aeroespacial para máxima rigidez torsional en curvas rápidas.",
    material: "Titanio Ti-6Al-4V",
    masa: 24, deltaCd: -0.002, deltaAf: 0.0, potenciaSolar: 0, capacidadBat: 0,
    archivos: [{ file: "01c_bastidor_titanio_pro.glb", color: "#94a3b8", metallic: 0.90, roughness: 0.24 }]
  }
];

PIEZAS_VARIANTES[5] = [
  {
    label: "Cubo Carbono Estándar",
    nombre: "Asiento Cubo de Carbono",
    descripcion: "Asiento anatómico de fibra de carbono con soporte lateral FIA.",
    material: "Fibra de Carbono 3K",
    masa: 5.5, deltaCd: 0.0, deltaAf: 0.0, potenciaSolar: 0, capacidadBat: 0,
    useCarbonTex: true,
    archivos: [{ file: "05_asiento_cubo_carbono.glb", color: "#1e293b", metallic: 0.48, roughness: 0.32 }]
  },
  {
    label: "Kevlar Sprint Ultraligero (-2.3 kg)",
    nombre: "Asiento Kevlar Sprint Ultraligero",
    descripcion: "Carcasa minimalista de aramida-kevlar diseñada para ahorrar peso en calificación.",
    material: "Kevlar + Carbono UD",
    masa: 3.2, deltaCd: 0.0, deltaAf: 0.0, potenciaSolar: 0, capacidadBat: 0,
    useCarbonTex: true,
    archivos: [{ file: "05b_asiento_kevlar_ultraligero.glb", color: "#ca8a04", metallic: 0.42, roughness: 0.36 }]
  },
  {
    label: "F1 Endurance Ergonómico",
    nombre: "Asiento F1 Endurance con Alcantara",
    descripcion: "Moldeado a medida con espuma viscoelástica ignífuga para carreras de resistencia.",
    material: "Carbono + Alcántara FIA",
    masa: 6.4, deltaCd: 0.0, deltaAf: 0.0, potenciaSolar: 0, capacidadBat: 0,
    archivos: [{ file: "05c_asiento_f1_ergonomico.glb", color: "#7f1d1d", metallic: 0.25, roughness: 0.65 }]
  }
];

PIEZAS_VARIANTES[7] = [
  {
    label: "Volante F1 Telemetría Rojo",
    nombre: "Volante F1 con Pantalla Telemetría",
    descripcion: "Volante tipo fórmula con pantalla LCD de telemetría y levas de regeneración.",
    material: "Aluminio CNC + Carbono",
    masa: 1.8, deltaCd: 0.0, deltaAf: 0.0, potenciaSolar: 0, capacidadBat: 0,
    archivos: [{ file: "07_volante_f1_telemetria.glb", color: "#dc2626", metallic: 0.65, roughness: 0.28 }]
  },
  {
    label: "F1 Carbono OLED Pro (-0.5 kg)",
    nombre: "Volante F1 Carbono OLED Pro",
    descripcion: "Estructura 100% carbono con display OLED de alta frecuencia y selectores rotativos.",
    material: "Carbono Forjado + Titanio",
    masa: 1.3, deltaCd: 0.0, deltaAf: 0.0, potenciaSolar: 0, capacidadBat: 0,
    useCarbonTex: true,
    archivos: [{ file: "07b_volante_f1_carbono_oled.glb", color: "#0f172a", metallic: 0.62, roughness: 0.22 }]
  },
  {
    label: "GT Mariposa Endurance",
    nombre: "Volante GT Mariposa Ergonomía Pro",
    descripcion: "Empuñadura ancha tipo prototipo Le Mans para máxima precisión en curvas rápidas.",
    material: "Magnesio + Alcántara",
    masa: 2.0, deltaCd: 0.0, deltaAf: 0.0, potenciaSolar: 0, capacidadBat: 0,
    archivos: [{ file: "07c_volante_gt_mariposa.glb", color: "#0284c7", metallic: 0.72, roughness: 0.26 }]
  }
];

PIEZAS_VARIANTES[9] = [
  {
    label: "Doble Horquilla Estándar",
    nombre: "Suspensión Delantera Doble Horquilla",
    descripcion: "Triángulos superpuestos de acero cromoly con amortiguadores coilover.",
    material: "Acero 4130 Cromoly",
    masa: 11, deltaCd: 0.010, deltaAf: 0.02, potenciaSolar: 0, capacidadBat: 0,
    archivos: [{ file: "09_suspension_delantera.glb", color: "#ef4444", metallic: 0.82, roughness: 0.28 }]
  },
  {
    label: "Push-Rod F1 Carbono (-3.2 kg)",
    nombre: "Suspensión Delantera Push-Rod F1",
    descripcion: "Brazos perfilados aerodinámicamente en carbono con barra de torsión interna tipo F1.",
    material: "Carbono Aero + Titanio",
    masa: 7.8, deltaCd: 0.004, deltaAf: 0.01, potenciaSolar: 0, capacidadBat: 0,
    useCarbonTex: true,
    archivos: [{ file: "09b_suspension_del_pushrod_f1.glb", color: "#f59e0b", metallic: 0.86, roughness: 0.20 }]
  }
];

PIEZAS_VARIANTES[10] = [
  {
    label: "Doble Horquilla Trasera",
    nombre: "Suspensión Trasera Independiente",
    descripcion: "Geometría trasera independiente optimizada para tracción constante.",
    material: "Acero 4130 + Aluminio",
    masa: 11, deltaCd: 0.009, deltaAf: 0.02, potenciaSolar: 0, capacidadBat: 0,
    archivos: [{ file: "10_suspension_trasera.glb", color: "#ef4444", metallic: 0.82, roughness: 0.28 }]
  },
  {
    label: "Pull-Rod F1 Carbono (-3.0 kg)",
    nombre: "Suspensión Trasera Pull-Rod F1",
    descripcion: "Baja el centro de gravedad y libera flujo de aire hacia el difusor trasero.",
    material: "Carbono Aero + Titanio",
    masa: 8.0, deltaCd: 0.004, deltaAf: 0.01, potenciaSolar: 0, capacidadBat: 0,
    useCarbonTex: true,
    archivos: [{ file: "10b_suspension_tras_pushrod_f1.glb", color: "#f59e0b", metallic: 0.86, roughness: 0.20 }]
  }
];

PIEZAS_VARIANTES[13] = [
  {
    label: "MPPT Estándar 97.5%",
    nombre: "Controlador Solar MPPT con Disipador",
    descripcion: "Seguidor de punto de máxima potencia con disipador pasivo de aluminio.",
    material: "Aluminio Anodizado + PCB",
    masa: 2.8, deltaCd: 0.0, deltaAf: 0.0, potenciaSolar: 40, capacidadBat: 0,
    archivos: [{ file: "13_controlador_mppt.glb", color: "#1d4ed8", metallic: 0.78, roughness: 0.26 }]
  },
  {
    label: "MPPT Dual GaN 99.1% (+95 W)",
    nombre: "Controlador MPPT Dual GaN Alta Eficiencia",
    descripcion: "Transistores de nitruro de galio (GaN) de doble canal con mínima pérdida térmica.",
    material: "GaN + Carcasa Cobre-Aluminio",
    masa: 2.4, deltaCd: 0.0, deltaAf: 0.0, potenciaSolar: 95, capacidadBat: 0,
    archivos: [{ file: "13b_mppt_dual_gan.glb", color: "#7c3aed", metallic: 0.85, roughness: 0.20 }]
  },
  {
    label: "MPPT Racing Bypass Ultraligero",
    nombre: "Controlador MPPT Racing Ultraligero",
    descripcion: "Módulo compacto de competición (-1.1 kg) optimizado para vueltas rápidas.",
    material: "Aluminio CNC Ultraligero",
    masa: 1.7, deltaCd: 0.0, deltaAf: 0.0, potenciaSolar: 55, capacidadBat: 0,
    archivos: [{ file: "13c_mppt_racing_bypass.glb", color: "#10b981", metallic: 0.82, roughness: 0.22 }]
  }
];

PIEZAS_VARIANTES[18] = [
  {
    label: "Catamarán Solar UPV (Estándar)",
    nombre: "Carrocería Catamarán Aerodinámica",
    descripcion: "Fuselaje compuesto tipo catamarán con pintura azul-blanco UPV de baja fricción.",
    material: "Fibra de Vidrio + Carbono",
    masa: 26, deltaCd: -0.040, deltaAf: 0.12, potenciaSolar: 0, capacidadBat: 0,
    archivos: [{ file: "18_carroceria_catamaran.glb", color: "#0ea5e9", metallic: 0.72, roughness: 0.18 }]
  },
  {
    label: "Fuselaje F1 Estrecho (-5 kg / -0.058 Cd)",
    nombre: "Carrocería Fuselaje Estrecho F1 Carbono",
    descripcion: "Perfil afinado en túnel de viento que reduce drásticamente el área frontal y el drag.",
    material: "Carbono Autoclave 3K",
    masa: 21, deltaCd: -0.058, deltaAf: 0.08, potenciaSolar: 0, capacidadBat: 0,
    useCarbonTex: true,
    archivos: [{ file: "18b_carroceria_f1_narrow.glb", color: "#dc2626", metallic: 0.78, roughness: 0.14 }]
  },
  {
    label: "Le Mans Cola Larga Aero (Endurance)",
    nombre: "Carrocería Le Mans Cola Larga",
    descripcion: "Extensión trasera tipo prototipo LMP1 para máxima estabilidad a alta velocidad.",
    material: "Carbono + Kevlar Pintura Perlada",
    masa: 24.5, deltaCd: -0.052, deltaAf: 0.10, potenciaSolar: 0, capacidadBat: 0,
    archivos: [{ file: "18c_carroceria_le_mans_aero.glb", color: "#f8fafc", metallic: 0.65, roughness: 0.14 }]
  }
];

PIEZAS_VARIANTES[19] = [
  {
    label: "Cúpula Policarbonato Clara",
    nombre: "Cúpula Transparente (Canopy)",
    descripcion: "Cúpula termoformada de policarbonato óptico con protección anti-rayaduras.",
    material: "Policarbonato Óptico",
    masa: 4.5, deltaCd: -0.015, deltaAf: 0.04, potenciaSolar: 0, capacidadBat: 0,
    archivos: [{ file: "19_cupula_cabina_canopy.glb", color: "#93c5fd", metallic: 0.25, roughness: 0.08, alpha: 0.42 }]
  },
  {
    label: "Burbuja Baja F1 (-0.024 Cd)",
    nombre: "Cúpula Burbuja Baja Perfil F1",
    descripcion: "Perfil aerodinámico rebajado de competición que reduce la estela turbulenta.",
    material: "Policarbonato Aeronáutico",
    masa: 3.6, deltaCd: -0.024, deltaAf: 0.02, potenciaSolar: 0, capacidadBat: 0,
    archivos: [{ file: "19b_cupula_burbuja_f1.glb", color: "#38bdf8", metallic: 0.35, roughness: 0.06, alpha: 0.46 }]
  },
  {
    label: "Cúpula Iridio UV Espejada",
    nombre: "Cúpula Polarizada Iridio UV",
    descripcion: "Recubrimiento dicroico dorado que refleja el 85% de la radiación infrarroja en cabina.",
    material: "Policarbonato + Recubrimiento Iridio",
    masa: 4.2, deltaCd: -0.018, deltaAf: 0.03, potenciaSolar: 0, capacidadBat: 0,
    archivos: [{ file: "19c_cupula_polarizada_uv.glb", color: "#f59e0b", metallic: 0.85, roughness: 0.06, alpha: 0.52 }]
  }
];

PIEZAS_VARIANTES[23] = [
  {
    label: "Carenados Estándar",
    nombre: "Carenados Aerodinámicos de Ruedas",
    descripcion: "Cubiertas aerodinámicas que reducen la turbulencia alrededor de los neumáticos.",
    material: "Fibra de Carbono",
    masa: 4.8, deltaCd: -0.014, deltaAf: 0.01, potenciaSolar: 0, capacidadBat: 0,
    useCarbonTex: true,
    archivos: [{ file: "23_carenados_ruedas.glb", color: "#0f172a", metallic: 0.55, roughness: 0.24 }]
  },
  {
    label: "Bargeboards F1 Carga Aero",
    nombre: "Carenados F1 con Bargeboards",
    descripcion: "Canalizan los vórtices de las ruedas delanteras hacia el suelo para mayor agarre.",
    material: "Carbono 3K Alta Rigidez",
    masa: 4.2, deltaCd: -0.018, deltaAf: 0.01, potenciaSolar: 0, capacidadBat: 0,
    useCarbonTex: true,
    archivos: [{ file: "23b_carenados_f1_bargeboards.glb", color: "#ef4444", metallic: 0.65, roughness: 0.20 }]
  },
  {
    label: "Carenado Total Eco (-0.025 Cd)",
    nombre: "Carenados Cerrados Eco-Maratón",
    descripcion: "Envolvente completa de mínima resistencia aerodinámica para máxima velocidad punta.",
    material: "Carbono Ultraligero UD",
    masa: 3.9, deltaCd: -0.025, deltaAf: 0.0, potenciaSolar: 0, capacidadBat: 0,
    useCarbonTex: true,
    archivos: [{ file: "23c_carenados_cerrados_eco.glb", color: "#0284c7", metallic: 0.68, roughness: 0.18 }]
  }
];

function mostrarToast(msg) {
  const el = document.getElementById("toast-alerta");
  if (!el) return;
  el.textContent = msg;
  el.classList.remove("hidden");
  clearTimeout(el._timer);
  el._timer = setTimeout(() => el.classList.add("hidden"), 3400);
}

// =========================================================================
// TEXTURAS PROCEDURALES OFFLINE DEL ENTORNO UPV
// =========================================================================
function crearTexturaAsfalto(scene) {
  const tex = new DynamicTexture("texAsfaltoF1", { width: 1024, height: 1024 }, scene, true);
  const ctx = tex.getContext();
  ctx.fillStyle = "#1b1f26";
  ctx.fillRect(0, 0, 1024, 1024);

  // Grano realista de asfalto de competición
  for (let i = 0; i < 18000; i++) {
    const x = (Math.sin(i * 12.9898) * 43758.5453) % 1;
    const y = (Math.sin(i * 78.233) * 24634.6345) % 1;
    const px = Math.abs(x) * 1024;
    const py = Math.abs(y) * 1024;
    const shade = 22 + Math.floor(Math.abs(Math.sin(i) * 24));
    ctx.fillStyle = `rgb(${shade},${shade + 2},${shade + 6})`;
    ctx.fillRect(px, py, 2, 2);
  }

  // Huellas sutiles de goma en la trazada ideal F1
  const gradTrack = ctx.createLinearGradient(0, 0, 1024, 0);
  gradTrack.addColorStop(0.0, "rgba(0,0,0,0)");
  gradTrack.addColorStop(0.28, "rgba(8,10,14,0.34)");
  gradTrack.addColorStop(0.50, "rgba(0,0,0,0.06)");
  gradTrack.addColorStop(0.72, "rgba(8,10,14,0.34)");
  gradTrack.addColorStop(1.0, "rgba(0,0,0,0)");
  ctx.fillStyle = gradTrack;
  ctx.fillRect(0, 0, 1024, 1024);

  // Líneas blancas continuas de límite de pista FIA
  ctx.fillStyle = "#f8fafc";
  ctx.fillRect(28, 0, 18, 1024);
  ctx.fillRect(978, 0, 18, 1024);

  tex.update();
  return tex;
}

function crearTexturaCrucePeatonal(scene) {
  const tex = new DynamicTexture("texCebra", { width: 512, height: 512 }, scene, false);
  const ctx = tex.getContext();
  ctx.fillStyle = "#1b1e23";
  ctx.fillRect(0, 0, 512, 512);
  ctx.fillStyle = "#f1f5f9";
  for (let y = 32; y < 480; y += 68) {
    ctx.fillRect(40, y, 432, 34);
  }
  tex.update();
  return tex;
}

function crearTexturaPisoTaller(scene) {
  const tex = new DynamicTexture("texTaller", { width: 1024, height: 1024 }, scene, false);
  const ctx = tex.getContext();
  ctx.fillStyle = "#2b323b";
  ctx.fillRect(0, 0, 1024, 1024);

  ctx.strokeStyle = "#1d2228";
  ctx.lineWidth = 3;
  for (let x = 0; x <= 1024; x += 64) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 1024); ctx.stroke();
  }
  for (let y = 0; y <= 1024; y += 64) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(1024, y); ctx.stroke();
  }

  ctx.strokeStyle = "#eab308";
  ctx.lineWidth = 14;
  ctx.strokeRect(330, 380, 364, 264);

  ctx.fillStyle = "rgba(34, 197, 94, 0.22)";
  ctx.fillRect(520, 340, 480, 42);
  ctx.fillRect(520, 642, 480, 42);

  tex.update();
  return tex;
}

function crearTexturaCieloOffline(scene) {
  const tex = new DynamicTexture("texSkyOffline", { width: 512, height: 512 }, scene, false);
  const ctx = tex.getContext();
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, "#1d4ed8");
  grad.addColorStop(0.45, "#3b82f6");
  grad.addColorStop(0.75, "#93c5fd");
  grad.addColorStop(1.0, "#dbeafe");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);
  tex.update();
  return tex;
}

function crearCartelMuro(scene, titulo, subtitulo, bgHex, accentHex) {
  const tex = new DynamicTexture("cartel_" + Math.random(), { width: 1024, height: 256 }, scene, false);
  const ctx = tex.getContext();
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 1024, 256);
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 12;
  ctx.strokeRect(10, 10, 1004, 236);
  ctx.fillStyle = accentHex;
  ctx.fillRect(10, 10, 26, 236);
  ctx.fillStyle = "#f8fafc";
  ctx.font = "bold 52px Segoe UI, sans-serif";
  ctx.fillText(titulo, 64, 114);
  ctx.fillStyle = accentHex;
  ctx.font = "bold 30px Segoe UI, sans-serif";
  ctx.fillText(subtitulo, 64, 178);
  tex.update();
  return tex;
}

function crearMesaIngenieria(scene, nombre, x, z, ancho, profundo, matAcero, matMadera) {
  const grupo = new TransformNode(nombre, scene);
  grupo.position.set(x, 0, z);

  const cubierta = MeshBuilder.CreateBox(nombre + "_top", { width: ancho, height: 0.06, depth: profundo }, scene);
  cubierta.position.y = 0.87;
  cubierta.parent = grupo;
  cubierta.material = matMadera;
  cubierta.receiveShadows = true;

  const repisa = MeshBuilder.CreateBox(nombre + "_shelf", { width: ancho - 0.16, height: 0.03, depth: profundo - 0.16 }, scene);
  repisa.position.y = 0.24;
  repisa.parent = grupo;
  repisa.material = matAcero;

  const dx = ancho / 2 - 0.08;
  const dz = profundo / 2 - 0.08;
  for (const px of [-dx, dx]) {
    for (const pz of [-dz, dz]) {
      const pata = MeshBuilder.CreateBox(nombre + "_leg", { width: 0.06, height: 0.86, depth: 0.06 }, scene);
      pata.position.set(px, 0.43, pz);
      pata.parent = grupo;
      pata.material = matAcero;
    }
  }
  return grupo;
}

function crearGabineteHerramientas(scene, x, z, rotY, matColor, matCromo) {
  const g = new TransformNode("toolchest_" + x + "_" + z, scene);
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  const cuerpo = MeshBuilder.CreateBox("tc_body", { width: 1.4, height: 0.96, depth: 0.62 }, scene);
  cuerpo.position.y = 0.56;
  cuerpo.parent = g;
  cuerpo.material = matColor;
  for (let i = 0; i < 5; i++) {
    const manija = MeshBuilder.CreateBox("tc_h_" + i, { width: 1.22, height: 0.025, depth: 0.04 }, scene);
    manija.position.set(0, 0.25 + i * 0.16, 0.32);
    manija.parent = g;
    manija.material = matCromo;
  }
  return g;
}

function crearArbolRealista(scene, x, z, escala, tipo, matTronco, matCopa1, matCopa2) {
  const arbol = new TransformNode("arbol_" + x + "_" + z, scene);
  arbol.position.set(x, 0, z);

  const borde = MeshBuilder.CreateTorus("alcorque", { diameter: 1.35 * escala, thickness: 0.14, tessellation: 16 }, scene);
  borde.position.y = 0.07;
  borde.parent = arbol;
  borde.material = matTronco;

  const alturaTronco = (2.2 + (tipo % 3) * 0.5) * escala;
  const tronco = MeshBuilder.CreateCylinder("tr", {
    height: alturaTronco,
    diameterTop: 0.24 * escala,
    diameterBottom: 0.42 * escala,
    tessellation: 12
  }, scene);
  tronco.position.y = alturaTronco / 2;
  tronco.parent = arbol;
  tronco.material = matTronco;

  const matUsado = tipo % 2 === 0 ? matCopa1 : matCopa2;

  if (tipo % 3 === 0) {
    const offsets = [
      { dx: 0, dy: alturaTronco + 1.1 * escala, dz: 0, s: 2.9 * escala },
      { dx: 0.9 * escala, dy: alturaTronco + 0.7 * escala, dz: 0.6 * escala, s: 2.2 * escala },
      { dx: -0.8 * escala, dy: alturaTronco + 0.8 * escala, dz: -0.5 * escala, s: 2.3 * escala },
      { dx: 0.2 * escala, dy: alturaTronco + 1.7 * escala, dz: -0.4 * escala, s: 2.0 * escala }
    ];
    offsets.forEach((o, idx) => {
      const copa = MeshBuilder.CreateIcoSphere("copa_" + idx, { radius: o.s * 0.5, subdivisions: 2 }, scene);
      copa.position.set(o.dx, o.dy, o.dz);
      copa.scaling.y = 0.82;
      copa.parent = arbol;
      copa.material = matUsado;
    });
  } else if (tipo % 3 === 1) {
    for (let k = 0; k < 3; k++) {
      const copa = MeshBuilder.CreateIcoSphere("copaAlt_" + k, { radius: (1.55 - k * 0.28) * escala, subdivisions: 2 }, scene);
      copa.position.set((k % 2 === 0 ? 0.25 : -0.25) * escala, alturaTronco + (0.9 + k * 1.05) * escala, 0);
      copa.parent = arbol;
      copa.material = matUsado;
    }
  } else {
    for (let h = 0; h < 7; h++) {
      const ang = (h * Math.PI * 2) / 7;
      const hoja = MeshBuilder.CreateBox("palma_" + h, { width: 2.3 * escala, height: 0.08 * escala, depth: 0.48 * escala }, scene);
      hoja.position.set(Math.cos(ang) * 0.95 * escala, alturaTronco + 0.2 * escala, Math.sin(ang) * 0.95 * escala);
      hoja.rotation.y = -ang;
      hoja.rotation.z = -0.35;
      hoja.parent = arbol;
      hoja.material = matCopa2;
    }
  }
  return arbol;
}

function crearHidranteDetallado(scene, x, z, matRojo, matCromo) {
  const h = new TransformNode("hidrante_" + x + "_" + z, scene);
  h.position.set(x, 0, z);
  const base = MeshBuilder.CreateCylinder("hbase", { height: 0.10, diameter: 0.40, tessellation: 16 }, scene);
  base.position.y = 0.05;
  base.parent = h;
  base.material = matRojo;
  const cuerpo = MeshBuilder.CreateCylinder("hc", { height: 0.68, diameter: 0.26, tessellation: 16 }, scene);
  cuerpo.position.y = 0.42;
  cuerpo.parent = h;
  cuerpo.material = matRojo;
  const anillo = MeshBuilder.CreateTorus("han", { diameter: 0.29, thickness: 0.04, tessellation: 16 }, scene);
  anillo.position.y = 0.72;
  anillo.parent = h;
  anillo.material = matCromo;
  const domo = MeshBuilder.CreateSphere("hd", { diameter: 0.28 }, scene);
  domo.position.y = 0.78;
  domo.parent = h;
  domo.material = matRojo;
  const tuercaSup = MeshBuilder.CreateCylinder("htop", { height: 0.09, diameter: 0.09, tessellation: 6 }, scene);
  tuercaSup.position.y = 0.94;
  tuercaSup.parent = h;
  tuercaSup.material = matCromo;
  const boca = MeshBuilder.CreateCylinder("hb", { height: 0.42, diameter: 0.11 }, scene);
  boca.rotation.z = Math.PI / 2;
  boca.position.y = 0.56;
  boca.parent = h;
  boca.material = matCromo;
  return h;
}

function crearBuzonPostalDetallado(scene, x, z, matAzul, matAcero, matRojo) {
  const b = new TransformNode("buzon_" + x + "_" + z, scene);
  b.position.set(x, 0, z);
  const poste = MeshBuilder.CreateBox("bp", { width: 0.11, height: 1.05, depth: 0.11 }, scene);
  poste.position.y = 0.525;
  poste.parent = b;
  poste.material = matAcero;
  const caja = MeshBuilder.CreateBox("bc", { width: 0.36, height: 0.30, depth: 0.54 }, scene);
  caja.position.y = 1.15;
  caja.parent = b;
  caja.material = matAzul;
  const techo = MeshBuilder.CreateCylinder("bt", { height: 0.54, diameter: 0.36, tessellation: 16 }, scene);
  techo.rotation.x = Math.PI / 2;
  techo.position.y = 1.30;
  techo.parent = b;
  techo.material = matAzul;
  const bandera = MeshBuilder.CreateBox("bband", { width: 0.03, height: 0.24, depth: 0.07 }, scene);
  bandera.position.set(0.20, 1.32, 0.14);
  bandera.parent = b;
  bandera.material = matRojo;
  return b;
}

function crearSenalTransito(scene, x, z, rotY, matAcero, matRojo, matBlanco) {
  const s = new TransformNode("senal_" + x + "_" + z, scene);
  s.position.set(x, 0, z);
  s.rotation.y = rotY;
  const tubo = MeshBuilder.CreateCylinder("st", { height: 2.6, diameter: 0.08 }, scene);
  tubo.position.y = 1.3;
  tubo.parent = s;
  tubo.material = matAcero;
  const disco = MeshBuilder.CreateCylinder("sd", { height: 0.04, diameter: 0.68, tessellation: 8 }, scene);
  disco.rotation.z = Math.PI / 2;
  disco.position.y = 2.45;
  disco.parent = s;
  disco.material = matRojo;
  const borde = MeshBuilder.CreateCylinder("sb", { height: 0.03, diameter: 0.74, tessellation: 8 }, scene);
  borde.rotation.z = Math.PI / 2;
  borde.position.y = 2.45;
  borde.parent = s;
  borde.material = matBlanco;
  return s;
}

function crearParadaBusCampus(scene, x, z, matUPVAzul, matVidrio, matMadera) {
  const p = new TransformNode("parada_" + x + "_" + z, scene);
  p.position.set(x, 0, z);
  for (const pz of [-1.8, 1.8]) {
    const col = MeshBuilder.CreateBox("pcol_" + pz, { width: 0.12, height: 2.6, depth: 0.12 }, scene);
    col.position.set(0.65, 1.3, pz);
    col.parent = p;
    col.material = matUPVAzul;
  }
  const techo = MeshBuilder.CreateBox("ptecho", { width: 1.7, height: 0.14, depth: 4.0 }, scene);
  techo.position.set(0.1, 2.65, 0);
  techo.parent = p;
  techo.material = matUPVAzul;
  const cristal = MeshBuilder.CreateBox("pcristal", { width: 0.05, height: 2.1, depth: 3.5 }, scene);
  cristal.position.set(0.65, 1.3, 0);
  cristal.parent = p;
  cristal.material = matVidrio;
  const banca = MeshBuilder.CreateBox("pbanca", { width: 0.45, height: 0.07, depth: 2.8 }, scene);
  banca.position.set(0.32, 0.52, 0);
  banca.parent = p;
  banca.material = matMadera;
  return p;
}

function crearBancaCampus(scene, x, z, rotY, matMadera, matAcero) {
  const g = new TransformNode("banca_" + x + "_" + z, scene);
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  const asiento = MeshBuilder.CreateBox("ba", { width: 0.55, height: 0.06, depth: 1.85 }, scene);
  asiento.position.y = 0.52;
  asiento.parent = g;
  asiento.material = matMadera;
  const respaldo = MeshBuilder.CreateBox("br", { width: 0.06, height: 0.45, depth: 1.85 }, scene);
  respaldo.position.set(-0.24, 0.78, 0);
  respaldo.parent = g;
  respaldo.material = matMadera;
  for (const pz of [-0.78, 0.78]) {
    const pata = MeshBuilder.CreateBox("bp_" + pz, { width: 0.52, height: 0.46, depth: 0.08 }, scene);
    pata.position.set(0, 0.28, pz);
    pata.parent = g;
    pata.material = matAcero;
  }
  return g;
}

// =========================================================================
// ESCENA PRINCIPAL UNIFICADA
// =========================================================================
const createScene = async function () {
  updateLoadingProgress(12, "Inicializando motor gráfico e iluminación PBR...");
  const scene = new Scene(engine);

  scene.clearColor = new Color4(0.42, 0.72, 0.98, 1.0);
  scene.fogMode = Scene.FOGMODE_EXP2;
  scene.fogDensity = 0.0010;
  scene.fogColor = new Color3(0.76, 0.88, 0.99);

  const skyDome = MeshBuilder.CreateSphere("skyDomeOffline", { diameter: 900, segments: 20, sideOrientation: Mesh.BACKSIDE }, scene);
  skyDome.isPickable = false;
  const matSky = new StandardMaterial("matSkyOffline", scene);
  matSky.disableLighting = true;
  matSky.emissiveTexture = crearTexturaCieloOffline(scene);
  skyDome.material = matSky;

  const hemiLight = new HemisphericLight("hemiLight", new Vector3(0, 1, 0), scene);
  hemiLight.intensity = 0.95;
  hemiLight.diffuse = new Color3(0.96, 0.98, 1.0);
  hemiLight.groundColor = new Color3(0.32, 0.36, 0.42);

  const luzSol = new DirectionalLight("luzSol", new Vector3(-0.45, -1.0, -0.35), scene);
  luzSol.position = new Vector3(45, 72, 30);
  luzSol.intensity = 1.95;

  // Post-procesado y Tone Mapping cinematográfico ACES para realismo PBR
  scene.imageProcessingConfiguration.toneMappingEnabled = true;
  scene.imageProcessingConfiguration.toneMappingType = 1; // ACES
  scene.imageProcessingConfiguration.exposure = 1.10;
  scene.imageProcessingConfiguration.contrast = 1.16;
  scene.environmentIntensity = 1.15;

  const shadowGen = new ShadowGenerator(2048, luzSol);
  shadowGen.usePercentageCloserFiltering = true;
  shadowGen.filteringQuality = ShadowGenerator.QUALITY_HIGH;
  shadowGen.bias = 0.0004;

  const luzGarajeCentro = new PointLight("luzGarajeCentro", new Vector3(0, 5.4, 0), scene);
  luzGarajeCentro.intensity = 1.45;
  const luzGarajeNorte = new PointLight("luzGarajeNorte", new Vector3(0, 5.0, -6.5), scene);
  luzGarajeNorte.intensity = 1.05;
  const luzGarajeSur = new PointLight("luzGarajeSur", new Vector3(0, 5.0, 6.5), scene);
  luzGarajeSur.intensity = 1.05;

  updateLoadingProgress(22, "Generando texturas PBR locales (fibra de carbono, celdas solares)...");
  const pbrLibrary = createPBRMaterialLibrary(scene);

  const obstaculosAABB = [];
  function registrarObstaculoAABB(nombre, cx, cz, widthX, depthZ) {
    obstaculosAABB.push({
      nombre,
      minX: cx - widthX * 0.5,
      maxX: cx + widthX * 0.5,
      minZ: cz - depthZ * 0.5,
      maxZ: cz + depthZ * 0.5
    });
  }

  const matPisoTaller = new PBRMaterial("matPisoTaller", scene);
  matPisoTaller.albedoTexture = crearTexturaPisoTaller(scene);
  matPisoTaller.roughness = 0.42;
  matPisoTaller.metallic = 0.14;

  const matMuroInt = new PBRMaterial("matMuroInt", scene);
  matMuroInt.albedoColor = new Color3(0.91, 0.93, 0.95);
  matMuroInt.roughness = 0.85;

  const matFachadaExt = new PBRMaterial("matFachadaExt", scene);
  matFachadaExt.albedoColor = new Color3(0.78, 0.81, 0.85);
  matFachadaExt.roughness = 0.72;

  const matUPVAzul = new PBRMaterial("matUPVAzul", scene);
  matUPVAzul.albedoColor = new Color3(0.05, 0.22, 0.45);
  matUPVAzul.roughness = 0.40;
  matUPVAzul.metallic = 0.30;

  const matUPVDorado = new PBRMaterial("matUPVDorado", scene);
  matUPVDorado.albedoColor = new Color3(0.92, 0.72, 0.12);
  matUPVDorado.roughness = 0.30;
  matUPVDorado.metallic = 0.65;

  const matAcero = new PBRMaterial("matAcero", scene);
  matAcero.albedoColor = new Color3(0.22, 0.25, 0.30);
  matAcero.metallic = 0.80;
  matAcero.roughness = 0.35;

  const matMadera = new PBRMaterial("matMadera", scene);
  matMadera.albedoColor = new Color3(0.56, 0.38, 0.22);
  matMadera.roughness = 0.55;

  const matCromo = new PBRMaterial("matCromo", scene);
  matCromo.albedoColor = new Color3(0.85, 0.88, 0.92);
  matCromo.metallic = 0.95;
  matCromo.roughness = 0.15;

  const matRojoHidrante = new PBRMaterial("matRojoHidrante", scene);
  matRojoHidrante.albedoColor = new Color3(0.82, 0.10, 0.12);
  matRojoHidrante.metallic = 0.45;
  matRojoHidrante.roughness = 0.35;

  const matBlanco = new PBRMaterial("matBlanco", scene);
  matBlanco.albedoColor = new Color3(0.95, 0.96, 0.98);
  matBlanco.roughness = 0.4;

  updateLoadingProgress(30, "Construyendo taller UPV y avenida del campus...");
  const pisoTaller = MeshBuilder.CreateGround("pisoTaller", { width: 22, height: 20 }, scene);
  pisoTaller.material = matPisoTaller;
  pisoTaller.receiveShadows = true;

  const muroTrasero = MeshBuilder.CreateBox("muroTrasero", { width: 0.4, height: 6.4, depth: 20.4 }, scene);
  muroTrasero.position.set(-11, 3.2, 0);
  muroTrasero.material = matMuroInt;
  registrarObstaculoAABB("Muro Trasero Garaje", -11, 0, 0.7, 20.4);

  const muroIzq = MeshBuilder.CreateBox("muroIzq", { width: 22.4, height: 6.4, depth: 0.4 }, scene);
  muroIzq.position.set(0, 3.2, -10);
  muroIzq.material = matMuroInt;
  registrarObstaculoAABB("Muro Norte Garaje", 0, -10, 22.4, 0.7);

  const muroDer = MeshBuilder.CreateBox("muroDer", { width: 22.4, height: 6.4, depth: 0.4 }, scene);
  muroDer.position.set(0, 3.2, 10);
  muroDer.material = matMuroInt;
  registrarObstaculoAABB("Muro Sur Garaje", 0, 10, 22.4, 0.7);

  for (const pz of [-9.7, 9.7]) {
    const pilastra = MeshBuilder.CreateBox("pilastra_" + pz, { width: 0.85, height: 6.8, depth: 1.0 }, scene);
    pilastra.position.set(11.05, 3.4, pz);
    pilastra.material = matUPVAzul;
    registrarObstaculoAABB("Pilastra Entrada Garaje", 11.05, pz, 1.0, 1.2);
  }

  const cornisaFrontal = MeshBuilder.CreateBox("cornisaUPV", { width: 1.2, height: 1.75, depth: 20.8 }, scene);
  cornisaFrontal.position.set(11.15, 6.0, 0);
  cornisaFrontal.material = matUPVAzul;

  const cartelPrincipalExt = MeshBuilder.CreatePlane("cartelPrincipalUPV", { width: 16.5, height: 1.45 }, scene);
  cartelPrincipalExt.position.set(11.78, 6.02, 0);
  cartelPrincipalExt.rotation.y = -Math.PI / 2;
  const matCartelExt = new StandardMaterial("matCartelExt", scene);
  matCartelExt.diffuseTexture = crearCartelMuro(
    scene,
    "Auto de carreras Solar",
    "UNIVERSIDAD POLITÉCNICA DE VICTORIA • LABORATORIO DE ENERGÍA SOLAR",
    "#091e3a",
    "#facc15"
  );
  cartelPrincipalExt.material = matCartelExt;

  const techo = MeshBuilder.CreateBox("techo", { width: 22.8, height: 0.26, depth: 20.8 }, scene);
  techo.position.set(0, 6.4, 0);
  techo.material = matFachadaExt;

  const porton = MeshBuilder.CreateBox("porton", { width: 0.18, height: 5.0, depth: 18.4 }, scene);
  porton.position.set(10.9, 2.5, 0);
  const matPorton = new PBRMaterial("matPorton", scene);
  matPorton.albedoColor = new Color3(0.14, 0.24, 0.38);
  matPorton.metallic = 0.78;
  matPorton.roughness = 0.35;
  porton.material = matPorton;

  let portonAbierto = false;
  let portonTargetY = 2.5;
  function alternarPorton(forzarAbrir = null) {
    const abrir = forzarAbrir !== null ? forzarAbrir : !portonAbierto;
    portonAbierto = abrir;
    portonTargetY = abrir ? 7.4 : 2.5;
  }

  for (const rz of [-0.72, 0.72]) {
    const riel = MeshBuilder.CreateBox("rielGaraje_" + rz, { width: 4.8, height: 0.06, depth: 0.56 }, scene);
    riel.position.set(0, 0.03, rz);
    riel.material = matAcero;
    riel.receiveShadows = true;
  }

  // Taller Box F1 despejado: las piezas se seleccionan y montan desde el Catálogo interactivo (sin mesas saturadas)

  crearGabineteHerramientas(scene, -9.8, -8.4, Math.PI / 2, matUPVAzul, matCromo);
  crearGabineteHerramientas(scene, -9.8,  8.4, Math.PI / 2, matUPVDorado, matCromo);

  try {
    const piezasExtra = createSafetyAndTools(scene, { spacing: 2.2, columns: 4, scale: 0.42 });
    const piecesMap = (piezasExtra instanceof Map) ? piezasExtra : (piezasExtra?.pieces || new Map());
    let slotIdx = 0;
    const cornerSpots = [
      new Vector3(9.4, 0, -8.5), new Vector3(7.6, 0, -8.8), new Vector3(5.8, 0, -8.8), new Vector3(4.0, 0, -8.8),
      new Vector3(9.4, 0,  8.5), new Vector3(7.6, 0,  8.8), new Vector3(5.8, 0,  8.8), new Vector3(4.0, 0,  8.8),
      new Vector3(-7.6, 0, -8.8), new Vector3(-5.8, 0, -8.8), new Vector3(-7.6, 0, 8.8), new Vector3(-5.8, 0, 8.8)
    ];
    piecesMap.forEach((node, name) => {
      const spot = cornerSpots[slotIdx % cornerSpots.length];
      node.position.copyFrom(spot);
      slotIdx++;
      node.getChildMeshes().forEach((m) => {
        shadowGen.addShadowCaster(m);
        m.metadata = {
          esHerramienta: true,
          name,
          label: node.metadata?.label || name,
          category: node.metadata?.category || "herramienta"
        };
      });
    });
  } catch (e) {
    console.warn("Omitiendo props adicionales de seguridad:", e);
  }

  const rampa = MeshBuilder.CreateGround("rampa", { width: 8.5, height: 18.4 }, scene);
  rampa.position.set(15.2, -0.005, 0);
  rampa.material = matPisoTaller;
  rampa.receiveShadows = true;

  // =========================================================================
  // CIRCUITO DE PRUEBAS ESTILO FÓRMULA 1 — AUTÓDROMO SOLAR UPV GP
  // =========================================================================
  const matAsfalto = new PBRMaterial("matAsfaltoF1", scene);
  matAsfalto.albedoTexture = crearTexturaAsfalto(scene);
  matAsfalto.albedoTexture.uScale = 1;
  matAsfalto.albedoTexture.vScale = 18;
  matAsfalto.roughness = 0.78;
  matAsfalto.metallic = 0.06;

  const matAsfaltoCurva = new PBRMaterial("matAsfaltoCurvaF1", scene);
  matAsfaltoCurva.albedoColor = new Color3(0.11, 0.13, 0.16);
  matAsfaltoCurva.roughness = 0.80;
  matAsfaltoCurva.metallic = 0.05;

  const matCesped = new PBRMaterial("matCespedF1", scene);
  matCesped.albedoColor = new Color3(0.15, 0.42, 0.17);
  matCesped.roughness = 0.94;

  const matGrava = new PBRMaterial("matGravaF1", scene);
  matGrava.albedoColor = new Color3(0.66, 0.62, 0.54);
  matGrava.roughness = 0.96;

  const matKerbRojo = new PBRMaterial("matKerbRojo", scene);
  matKerbRojo.albedoColor = new Color3(0.84, 0.11, 0.14);
  matKerbRojo.roughness = 0.55;

  const matKerbBlanco = new PBRMaterial("matKerbBlanco", scene);
  matKerbBlanco.albedoColor = new Color3(0.95, 0.96, 0.98);
  matKerbBlanco.roughness = 0.52;

  const matMuroTecpro = new PBRMaterial("matMuroTecpro", scene);
  matMuroTecpro.albedoColor = new Color3(0.14, 0.17, 0.22);
  matMuroTecpro.roughness = 0.65;
  matMuroTecpro.metallic = 0.25;

  const matPoste = new PBRMaterial("matPoste", scene);
  matPoste.albedoColor = new Color3(0.20, 0.23, 0.27);
  matPoste.metallic = 0.85;
  matPoste.roughness = 0.28;

  const matCopa1 = new PBRMaterial("matCopa1", scene);
  matCopa1.albedoColor = new Color3(0.13, 0.36, 0.15);
  matCopa1.roughness = 0.88;
  const matCopa2 = new PBRMaterial("matCopa2", scene);
  matCopa2.albedoColor = new Color3(0.22, 0.48, 0.18);
  matCopa2.roughness = 0.85;
  const matTronco = new PBRMaterial("matTronco", scene);
  matTronco.albedoColor = new Color3(0.32, 0.21, 0.13);

  // Terreno verde del autódromo
  const terreno = MeshBuilder.CreateGround("terrenoF1", { width: 760, height: 760 }, scene);
  terreno.position.set(80, -0.05, 0);
  terreno.material = matCesped;
  terreno.receiveShadows = true;

  // Escapatorias de grava en las zonas de frenada (Curvas Sur y Norte)
  for (const gz of [156, -156]) {
    const grava = MeshBuilder.CreateGround("grava_" + gz, { width: 155, height: 42 }, scene);
    grava.position.set(84, -0.025, gz);
    grava.material = matGrava;
    grava.receiveShadows = true;
  }

  // Pit Lane conectado directo a la rampa del Box UPV (X = 18..28)
  const pitLane = MeshBuilder.CreateGround("pitLaneF1", { width: 14, height: 90 }, scene);
  pitLane.position.set(22.5, -0.004, 0);
  pitLane.material = matAsfaltoCurva;
  pitLane.receiveShadows = true;

  // Línea blanca separadora Pit Lane / Recta Principal
  const pitLine = MeshBuilder.CreateGround("pitLineF1", { width: 0.35, height: 86 }, scene);
  pitLine.position.set(25.2, 0.005, 0);
  pitLine.material = matKerbBlanco;

  // Recta Principal de Meta (X = 36, Z = -125..125, ancho 18m)
  const rectaPrincipal = MeshBuilder.CreateGround("rectaPrincipalF1", { width: 18, height: 250 }, scene);
  rectaPrincipal.position.set(36, -0.008, 0);
  rectaPrincipal.material = matAsfalto;
  rectaPrincipal.receiveShadows = true;

  // Recta Trasera de Alta Velocidad (X = 132, Z = -125..125, ancho 18m)
  const rectaTrasera = MeshBuilder.CreateGround("rectaTraseraF1", { width: 18, height: 250 }, scene);
  rectaTrasera.position.set(132, -0.008, 0);
  rectaTrasera.material = matAsfalto;
  rectaTrasera.receiveShadows = true;

  // Enlace Curva Sur (Z = 134, X = 36..132) y Curva Norte (Z = -134, X = 36..132)
  const matAsfaltoHoriz = matAsfalto.clone("matAsfaltoHorizF1");
  matAsfaltoHoriz.albedoTexture = crearTexturaAsfalto(scene);
  matAsfaltoHoriz.albedoTexture.uScale = 1;
  matAsfaltoHoriz.albedoTexture.vScale = 8;
  matAsfaltoHoriz.albedoTexture.wAng = Math.PI / 2;

  for (const cz of [134, -134]) {
    const enlace = MeshBuilder.CreateGround("enlaceF1_" + cz, { width: 114, height: 18 }, scene);
    enlace.position.set(84, -0.009, cz);
    enlace.material = matAsfaltoHoriz;
    enlace.receiveShadows = true;

    // Esquinas redondeadas de asfalto en las 4 curvas principales
    for (const cx of [36, 132]) {
      const esquina = MeshBuilder.CreateDisc(`curvaDisc_${cx}_${cz}`, { radius: 13.5, tessellation: 24 }, scene);
      esquina.rotation.x = Math.PI / 2;
      esquina.position.set(cx, -0.007, cz);
      esquina.material = matAsfaltoCurva;
      esquina.receiveShadows = true;
    }
  }

  // Línea de Meta a cuadros + Parrilla de Salida F1 en la Recta Principal
  const texMeta = new DynamicTexture("texMetaF1", { width: 512, height: 128 }, scene, false);
  const ctxMeta = texMeta.getContext();
  const sq = 32;
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 16; c++) {
      ctxMeta.fillStyle = (r + c) % 2 === 0 ? "#f8fafc" : "#0f172a";
      ctxMeta.fillRect(c * sq, r * sq, sq, sq);
    }
  }
  texMeta.update();
  const matMeta = new PBRMaterial("matMetaF1", scene);
  matMeta.albedoTexture = texMeta;
  matMeta.roughness = 0.6;
  const lineaMeta = MeshBuilder.CreateGround("lineaMetaF1", { width: 17.2, height: 3.2 }, scene);
  lineaMeta.position.set(36, 0.006, 12);
  lineaMeta.material = matMeta;

  // Cajones de Parrilla de Salida F1 (6 posiciones escalonadas)
  for (let g = 0; g < 6; g++) {
    const gx = (g % 2 === 0) ? 32.5 : 39.5;
    const gz = -2 - g * 9.5;
    const barFront = MeshBuilder.CreateGround(`gridFront_${g}`, { width: 3.2, height: 0.25 }, scene);
    barFront.position.set(gx, 0.006, gz);
    barFront.material = matKerbBlanco;
    for (const side of [-1.5, 1.5]) {
      const barSide = MeshBuilder.CreateGround(`gridSide_${g}_${side}`, { width: 0.22, height: 2.2 }, scene);
      barSide.position.set(gx + side, 0.006, gz - 1.0);
      barSide.material = matKerbBlanco;
    }
  }

  // Pórtico de Salida F1 con 5 Semáforos Rojos Luminosos
  for (const px of [25.6, 46.4]) {
    const pilar = MeshBuilder.CreateBox("porticoPilar_" + px, { width: 0.9, height: 7.2, depth: 0.9 }, scene);
    pilar.position.set(px, 3.6, 12);
    pilar.material = matPoste;
    registrarObstaculoAABB("Pilar Pórtico F1", px, 12, 1.1, 1.1);
  }
  const vigaPortico = MeshBuilder.CreateBox("porticoVigaF1", { width: 22.0, height: 1.5, depth: 1.1 }, scene);
  vigaPortico.position.set(36, 6.7, 12);
  vigaPortico.material = matUPVAzul;

  const cartelPortico = MeshBuilder.CreatePlane("cartelPorticoF1", { width: 20.5, height: 1.3 }, scene);
  cartelPortico.position.set(36, 6.7, 11.42);
  const matCartelPortico = new StandardMaterial("matCartelPorticoF1", scene);
  matCartelPortico.diffuseTexture = crearCartelMuro(
    scene,
    "UPV SOLAR GP • CIRCUITO F1",
    "FIA FORMULA SOLAR TEST TRACK • TELEMETRÍA EN VIVO",
    "#0f172a",
    "#ef4444"
  );
  cartelPortico.material = matCartelPortico;

  // 5 luces de semáforo F1 colgando del pórtico
  const matLuzRojaF1 = new StandardMaterial("matLuzRojaF1", scene);
  matLuzRojaF1.emissiveColor = new Color3(1.0, 0.12, 0.12);
  matLuzRojaF1.diffuseColor = new Color3(0.9, 0.1, 0.1);
  for (let s = -2; s <= 2; s++) {
    const cajaSem = MeshBuilder.CreateBox("semBox_" + s, { width: 0.8, height: 1.2, depth: 0.45 }, scene);
    cajaSem.position.set(36 + s * 2.2, 5.4, 12);
    cajaSem.material = matMuroTecpro;
    const foco = MeshBuilder.CreateSphere("semFoco_" + s, { diameter: 0.42 }, scene);
    foco.position.set(36 + s * 2.2, 5.25, 11.72);
    foco.material = matLuzRojaF1;
  }

  // Función auxiliar para pianos (kerbs) rojo y blanco estilo F1
  function crearPianoF1(nombre, x, z, largo, ancho, horizontal = false) {
    const segs = Math.max(4, Math.floor(largo / 2.2));
    const step = largo / segs;
    for (let k = 0; k < segs; k++) {
      const offset = -largo * 0.5 + (k + 0.5) * step;
      const box = MeshBuilder.CreateBox(
        `${nombre}_${k}`,
        horizontal ? { width: step, height: 0.10, depth: ancho } : { width: ancho, height: 0.10, depth: step },
        scene
      );
      box.position.set(horizontal ? x + offset : x, 0.04, horizontal ? z : z + offset);
      box.material = (k % 2 === 0) ? matKerbRojo : matKerbBlanco;
      box.receiveShadows = true;
    }
  }

  // Pianos en los ápices y salidas de las 4 curvas F1
  crearPianoF1("kerb_sw_in",  45.4, 114, 24, 1.2, false);
  crearPianoF1("kerb_sw_out", 26.6, 120, 26, 1.2, false);
  crearPianoF1("kerb_se_in", 122.6, 114, 24, 1.2, false);
  crearPianoF1("kerb_se_out",141.4, 120, 26, 1.2, false);
  crearPianoF1("kerb_nw_in",  45.4,-114, 24, 1.2, false);
  crearPianoF1("kerb_nw_out", 26.6,-120, 26, 1.2, false);
  crearPianoF1("kerb_ne_in", 122.6,-114, 24, 1.2, false);
  crearPianoF1("kerb_ne_out",141.4,-120, 26, 1.2, false);
  crearPianoF1("kerb_s_apex", 84, 124.6, 68, 1.2, true);
  crearPianoF1("kerb_n_apex", 84,-124.6, 68, 1.2, true);

  // Gradas F1 en la Recta Principal (lado Este interior)
  for (let gz of [-55, 0, 55]) {
    for (let tier = 0; tier < 4; tier++) {
      const grada = MeshBuilder.CreateBox(`gradaF1_${gz}_${tier}`, { width: 2.2, height: 0.9, depth: 36 }, scene);
      grada.position.set(54 + tier * 2.1, 0.45 + tier * 0.85, gz);
      grada.material = (tier % 2 === 0) ? matUPVAzul : matFachadaExt;
    }
    const techoGrada = MeshBuilder.CreateBox(`techoGrada_${gz}`, { width: 9.5, height: 0.35, depth: 38 }, scene);
    techoGrada.position.set(57.2, 5.8, gz);
    techoGrada.material = matBlanco;
    registrarObstaculoAABB(`Grada Principal F1 (${gz})`, 57.2, gz, 9.5, 37);
  }

  // Torre de Control de Carrera F1 junto a la línea de meta
  const torre = MeshBuilder.CreateBox("torreControlF1", { width: 7, height: 14, depth: 8 }, scene);
  torre.position.set(54, 7, 24);
  torre.material = matUPVAzul;
  const torreVidrio = MeshBuilder.CreateBox("torreVidrioF1", { width: 7.4, height: 3.2, depth: 8.4 }, scene);
  torreVidrio.position.set(54, 11.5, 24);
  torreVidrio.material = matCromo;
  registrarObstaculoAABB("Torre de Control F1", 54, 24, 7.5, 8.5);

  // Barreras perimetrales Tecpro del circuito (respetando la salida del Garaje en X=11..26, Z=-12..12)
  function crearBarreraF1(nombre, cx, cz, w, d, mat = matMuroTecpro) {
    const b = MeshBuilder.CreateBox(nombre, { width: w, height: 1.35, depth: d }, scene);
    b.position.set(cx, 0.675, cz);
    b.material = mat;
    registrarObstaculoAABB(nombre, cx, cz, w + 0.4, d + 0.4);
  }

  // Borde exterior Oeste (dividido para dejar paso libre del Pit Lane / Garaje)
  crearBarreraF1("Barrera Oeste Norte", 15.0, -90, 1.2, 136, matMuroTecpro);
  crearBarreraF1("Barrera Oeste Sur",   15.0,  90, 1.2, 136, matMuroTecpro);
  // Borde exterior Este, Norte y Sur
  crearBarreraF1("Barrera Este F1",  152.0,    0, 1.4, 324, matMuroTecpro);
  crearBarreraF1("Barrera Sur F1",    83.5,  162, 138, 1.4, matKerbRojo);
  crearBarreraF1("Barrera Norte F1",  83.5, -162, 138, 1.4, matKerbRojo);

  // Isla central interior del circuito (entre Recta Principal X=45 y Recta Trasera X=123)
  crearBarreraF1("Muro Interior Oeste",  48.5, 0, 1.0, 224, matMuroTecpro);
  crearBarreraF1("Muro Interior Este",  119.5, 0, 1.0, 224, matMuroTecpro);
  crearBarreraF1("Muro Interior Norte",  84.0, -112, 72, 1.0, matUPVDorado);
  crearBarreraF1("Muro Interior Sur",    84.0,  112, 72, 1.0, matUPVDorado);

  // Árboles decorativos en el perímetro exterior del autódromo
  for (let tz = -140; tz <= 140; tz += 35) {
    crearArbolRealista(scene, 164, tz, 1.15, Math.abs(tz) % 3, matTronco, matCopa1, matCopa2);
    if (Math.abs(tz) > 30) {
      crearArbolRealista(scene, 4, tz, 1.05, (Math.abs(tz) + 1) % 3, matTronco, matCopa1, matCopa2);
    }
  }

  // ========================================================
  // NODO RAÍZ DEL AUTO (EJE +X HACIA ADELANTE, GARAGE X=0, Z=0)
  // ========================================================
  const autoRaiz = new TransformNode("autoSolarRaiz", scene);
  autoRaiz.position.set(GARAGE_X, 0.06, GARAGE_Z);

  const autoAnchorMesh = MeshBuilder.CreateBox("autoAnchor", { size: 0.15 }, scene);
  autoAnchorMesh.parent = autoRaiz;
  autoAnchorMesh.position.set(0, 0.45, 0);
  autoAnchorMesh.isVisible = false;

  const texParticula = new DynamicTexture("texParticula", 64, scene, false);
  const ctxP = texParticula.getContext();
  const gradP = ctxP.createRadialGradient(32, 32, 2, 32, 32, 30);
  gradP.addColorStop(0, "rgba(255, 255, 255, 1)");
  gradP.addColorStop(0.4, "rgba(255, 200, 80, 0.8)");
  gradP.addColorStop(1, "rgba(255, 80, 0, 0)");
  ctxP.fillStyle = gradP;
  ctxP.fillRect(0, 0, 64, 64);
  texParticula.update();

  const psExplosion = new ParticleSystem("psExplosion", 600, scene);
  psExplosion.particleTexture = texParticula;
  psExplosion.emitter = autoAnchorMesh;
  psExplosion.minEmitBox = new Vector3(-1.2, 0.0, -0.7);
  psExplosion.maxEmitBox = new Vector3(1.2, 0.5, 0.7);
  psExplosion.color1 = new Color4(1.0, 0.85, 0.2, 1.0);
  psExplosion.color2 = new Color4(1.0, 0.25, 0.05, 1.0);
  psExplosion.colorDead = new Color4(0.15, 0.15, 0.15, 0.0);
  psExplosion.minSize = 0.25;
  psExplosion.maxSize = 1.15;
  psExplosion.minLifeTime = 0.35;
  psExplosion.maxLifeTime = 1.1;
  psExplosion.emitRate = 0;
  psExplosion.direction1 = new Vector3(-4, 5, -4);
  psExplosion.direction2 = new Vector3(4, 10, 4);
  psExplosion.gravity = new Vector3(0, -9.8, 0);
  psExplosion.start();

  const psHumo = new ParticleSystem("psHumo", 200, scene);
  psHumo.particleTexture = texParticula;
  psHumo.emitter = autoAnchorMesh;
  psHumo.minEmitBox = new Vector3(-0.6, 0.2, -0.3);
  psHumo.maxEmitBox = new Vector3(0.6, 0.4, 0.3);
  psHumo.color1 = new Color4(0.25, 0.25, 0.28, 0.65);
  psHumo.color2 = new Color4(0.12, 0.12, 0.14, 0.45);
  psHumo.colorDead = new Color4(0.05, 0.05, 0.05, 0.0);
  psHumo.minSize = 0.22;
  psHumo.maxSize = 0.75;
  psHumo.minLifeTime = 0.5;
  psHumo.maxLifeTime = 1.4;
  psHumo.emitRate = 0;
  psHumo.direction1 = new Vector3(-0.5, 2.2, -0.5);
  psHumo.direction2 = new Vector3(0.5, 3.8, 0.5);
  psHumo.start();

  const tireSmokePS = createTireSmokeParticleSystem(scene, autoAnchorMesh);

  const camOrbital = new ArcRotateCamera(
    "camOrbital",
    Math.PI * 0.25,
    Math.PI * 0.34,
    9.2,
    new Vector3(GARAGE_X, 0.55, GARAGE_Z),
    scene
  );
  camOrbital.lowerRadiusLimit = 1.4;
  camOrbital.upperRadiusLimit = 45;
  camOrbital.upperBetaLimit = Math.PI * 0.48;
  camOrbital.attachControl(canvas, true);

  const camPersecucion = new FollowCamera("camPersecucion", new Vector3(-6, 3, 0), scene);
  camPersecucion.lockedTarget = autoAnchorMesh;
  camPersecucion.radius = 6.2;
  camPersecucion.heightOffset = 1.9;
  camPersecucion.rotationOffset = -90;
  camPersecucion.cameraAcceleration = 0.15;
  camPersecucion.maxCameraSpeed = 28;

  const camCabina = new UniversalCamera("camCabina", new Vector3(0.08, 0.58, 0), scene);
  camCabina.parent = autoRaiz;
  camCabina.minZ = 0.04;
  camCabina.fov = 0.92;
  camCabina.setTarget(new Vector3(6.0, 0.45, 0));

  const camCapo = new UniversalCamera("camCapo", new Vector3(0.95, 0.58, 0), scene);
  camCapo.parent = autoRaiz;
  camCapo.minZ = 0.05;
  camCapo.setTarget(new Vector3(8.0, 0.38, 0));

  const listaCamaras = [
    { cam: camOrbital, nombre: "1. Garaje UPV (Orbital Libre)" },
    { cam: camPersecucion, nombre: "2. Persecución Trasera" },
    { cam: camCabina, nombre: "3. Interior Cabina (Vista Piloto)" },
    { cam: camCapo, nombre: "4. Vista Exterior Nariz / Capó" }
  ];
  let idxCamara = 0;

  function activarCamara(indice) {
    idxCamara = indice % listaCamaras.length;
    const sel = listaCamaras[idxCamara];
    camOrbital.detachControl();
    scene.activeCamera = sel.cam;
    if (idxCamara === 0) camOrbital.attachControl(canvas, true);
    mostrarToast(`Vista: ${sel.nombre}`);
  }

  const matHolograma = new StandardMaterial("matHolograma", scene);
  matHolograma.emissiveColor = new Color3(0.15, 0.80, 1.0);
  matHolograma.diffuseColor = new Color3(0.05, 0.55, 0.95);
  matHolograma.alpha = 0.28;
  matHolograma.backFaceCulling = false;

  const matHologramaSnap = new StandardMaterial("matHologramaSnap", scene);
  matHologramaSnap.emissiveColor = new Color3(0.13, 0.92, 0.45);
  matHologramaSnap.diffuseColor = new Color3(0.05, 0.75, 0.35);
  matHologramaSnap.alpha = 0.46;
  matHologramaSnap.backFaceCulling = false;

  const piezasEstado = [];
  const listaUI = document.getElementById("lista-piezas");
  const selectPiezaUI = document.getElementById("select-pieza-activa");
  const carroceriaMats = [];
  let vistaExplosion = false;
  let guiaHolograficaActiva = true;
  let piezaSeleccionadaIdx = 0;

  for (let i = 0; i < PIEZAS_DATA.length; i++) {
    const cfg = PIEZAS_DATA[i];
    const prog = 35 + Math.round(((i + 1) / PIEZAS_DATA.length) * 58);
    updateLoadingProgress(prog, `Cargando GLB (${i + 1}/${PIEZAS_DATA.length}): ${cfg.nombre}...`);

    if (cfg.fase) {
      const divFase = document.createElement("li");
      divFase.className = "fase-divider";
      divFase.textContent = cfg.fase;
      listaUI.appendChild(divFase);
    }

    const piezaPivot = new TransformNode("pivot_" + cfg.id, scene);
    piezaPivot.parent = autoRaiz;
    piezaPivot.position.set(0, 0, 0);

    const ghostPivot = new TransformNode("ghost_" + cfg.id, scene);
    ghostPivot.parent = autoRaiz;
    ghostPivot.position = Vector3.Zero();

    const meshesPieza = [];
    const ghostMeshes = [];
    const rootNodes = [];

    for (let s = 0; s < cfg.archivos.length; s++) {
      const sub = cfg.archivos[s];
      const result = await SceneLoader.ImportMeshAsync("", "./modelos/", sub.file, scene);

      const mat = new PBRMaterial(`mat_${cfg.id}_${s}`, scene);
      mat.albedoColor = Color3.FromHexString(sub.color);
      mat.metallic = sub.metallic;
      mat.roughness = sub.roughness;
      if (sub.alpha) mat.alpha = sub.alpha;
      mat.backFaceCulling = false;

      if (cfg.paintableBody) {
        mat.clearCoat.isEnabled = true;
        mat.clearCoat.intensity = 1.0;
        mat.clearCoat.roughness = 0.05;
        carroceriaMats.push(mat);
      } else if (cfg.useCarbonTex) {
        mat.albedoTexture = pbrLibrary.textures.carbon;
        mat.albedoColor = new Color3(0.95, 0.95, 0.98);
        mat.clearCoat.isEnabled = true;
        mat.clearCoat.intensity = 0.55;
      } else if (cfg.useSolarTex && s === 0) {
        mat.albedoTexture = pbrLibrary.textures.solar;
        mat.albedoColor = new Color3(0.92, 0.95, 1.0);
        mat.emissiveColor = new Color3(0.02, 0.06, 0.16);
        mat.clearCoat.isEnabled = true;
        mat.clearCoat.intensity = 0.95;
      }

      result.meshes.forEach((m) => {
        if (!m.parent) {
          m.parent = piezaPivot;
          rootNodes.push(m);
        }

        if (m.getTotalVertices && m.getTotalVertices() > 0) {
          m.material = mat;
          m.isPickable = true;
          m.metadata = { piezaIndex: i };
          meshesPieza.push(m);
          shadowGen.addShadowCaster(m);

          const ghostClone = m.clone(`ghostMesh_${cfg.id}_${s}`);
          if (m.parent && m.parent !== piezaPivot) {
            const ghostSubRoot = new TransformNode(`ghostRoot_${cfg.id}_${s}`, scene);
            ghostSubRoot.parent = ghostPivot;
            ghostSubRoot.scaling.copyFrom(m.parent.scaling);
            if (m.parent.rotationQuaternion) {
              ghostSubRoot.rotationQuaternion = m.parent.rotationQuaternion.clone();
            }
            ghostClone.parent = ghostSubRoot;
          } else {
            ghostClone.parent = ghostPivot;
          }
          ghostClone.material = matHolograma;
          ghostClone.isPickable = false;
          ghostMeshes.push(ghostClone);
        }
      });
    }

    // Calcular centro geométrico de montaje en coordenadas locales del auto
    let mountCenterLocal = Vector3.Zero();
    if (meshesPieza.length > 0) {
      let minV = new Vector3(Infinity, Infinity, Infinity);
      let maxV = new Vector3(-Infinity, -Infinity, -Infinity);
      meshesPieza.forEach((m) => {
        m.computeWorldMatrix(true);
        const bb = m.getBoundingInfo().boundingBox;
        minV = Vector3.Minimize(minV, bb.minimumWorld.subtract(autoRaiz.position));
        maxV = Vector3.Maximize(maxV, bb.maximumWorld.subtract(autoRaiz.position));
      });
      mountCenterLocal = minV.add(maxV).scale(0.5);
    }

    let wheelSteerNode = null;
    let wheelSpinNode = null;
    if (cfg.ruedaPos && meshesPieza.length > 0) {
      const refMesh = meshesPieza[0];
      refMesh.computeWorldMatrix(true);
      const hubCenter = refMesh.getBoundingInfo().boundingBox.centerWorld.subtract(autoRaiz.position);

      wheelSteerNode = new TransformNode("wheelSteer_" + cfg.id, scene);
      wheelSteerNode.parent = piezaPivot;
      wheelSteerNode.position.copyFrom(hubCenter);

      wheelSpinNode = new TransformNode("wheelSpin_" + cfg.id, scene);
      wheelSpinNode.parent = wheelSteerNode;

      const wheelOffsetNode = new TransformNode("wheelOffset_" + cfg.id, scene);
      wheelOffsetNode.parent = wheelSpinNode;
      wheelOffsetNode.position.copyFrom(hubCenter.scale(-1));

      rootNodes.forEach((rn) => {
        rn.parent = wheelOffsetNode;
      });
    }

    // Las piezas sin montar viven en el catálogo y no sobre las mesas del taller
    piezaPivot.position.copyFrom(cfg.offsetExplosion.scale(0.55));
    piezaPivot.setEnabled(false);

    if (selectPiezaUI) {
      const opt = document.createElement("option");
      opt.value = String(i);
      opt.textContent = `[${cfg.code}] ${cfg.nombre}`;
      selectPiezaUI.appendChild(opt);
    }

    const varsCfg = PIEZAS_VARIANTES[cfg.id];
    const tieneVarsCfg = !!(varsCfg && varsCfg.length > 1);

    const li = document.createElement("li");
    li.className = "pieza-item pieza-card";
    li.dataset.grupo = i < 12 ? "chasis" : (i < 27 ? "motriz" : "aero");
    li.dataset.tieneVars = tieneVarsCfg ? "1" : "0";
    li.innerHTML = `
      <div class="pieza-card-head">
        <div class="pieza-left">
          <span class="key-cap">${cfg.code}</span>
          <span class="pieza-nombre-txt">${cfg.nombre}</span>
        </div>
        <span class="estado-dot">En catálogo</span>
      </div>
      <div class="pieza-card-meta">
        <span class="meta-chip">⚖️ ${cfg.masa} kg</span>
        <span class="meta-chip">🌬️ ΔCd ${cfg.deltaCd >= 0 ? "+" : ""}${cfg.deltaCd}</span>
        ${cfg.potenciaSolar ? `<span class="meta-chip solar">☀️ ${cfg.potenciaSolar}W</span>` : ""}
        ${cfg.capacidadBat ? `<span class="meta-chip bat">🔋 ${cfg.capacidadBat}kWh</span>` : ""}
        ${tieneVarsCfg ? `<span class="meta-chip vars">${varsCfg.length} opciones .glb</span>` : ""}
      </div>
      <div class="pieza-card-actions">
        ${tieneVarsCfg ? `<select class="pieza-var-select" aria-label="Variante de ${cfg.nombre}">
          ${varsCfg.map((v, vIdx) => `<option value="${vIdx}">${v.label}</option>`).join("")}
        </select>` : ""}
        <button type="button" class="pieza-mount-btn">➕ Montar</button>
      </div>
    `;

    const selVarEl = li.querySelector(".pieza-var-select");
    if (selVarEl) {
      selVarEl.addEventListener("click", (ev) => ev.stopPropagation());
      selVarEl.addEventListener("change", async (ev) => {
        ev.stopPropagation();
        const vIdx = parseInt(selVarEl.value, 10) || 0;
        selVarEl.disabled = true;
        await cambiarVariantePieza(i, vIdx);
        selVarEl.disabled = false;
      });
    }

    const mountBtn = li.querySelector(".pieza-mount-btn");
    mountBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      const estaMontada = piezasEstado[i].montada && !piezasEstado[i].desprendida;
      moverPieza(i, !estaMontada);
      seleccionarPieza(i, false);
    });

    li.addEventListener("click", () => {
      seleccionarPieza(i, true);
    });
    listaUI.appendChild(li);

    piezasEstado.push({
      cfg,
      pivot: piezaPivot,
      ghost: ghostPivot,
      ghostMeshes,
      mountCenterLocal,
      wheelSteerNode,
      wheelSpinNode,
      meshes: meshesPieza,
      li,
      variantIndex: 0,
      montada: false,
      desprendida: false,
      velFisica: Vector3.Zero(),
      rotFisica: Vector3.Zero(),
      targetPos: cfg.offsetExplosion.scale(0.55)
    });
  }

  function seleccionarPieza(idx, notificar = false) {
    if (idx < 0 || idx >= piezasEstado.length) return;
    piezaSeleccionadaIdx = idx;
    if (selectPiezaUI) {
      selectPiezaUI.value = String(idx);
    }
    const selItem = piezasEstado[idx];
    piezasEstado.forEach((p, k) => {
      const esSel = (k === idx);
      p.li.classList.toggle("seleccionada", esSel);
      p.meshes.forEach((m) => {
        if (esSel && !p.montada) {
          m.renderOutline = true;
          m.outlineColor = new Color3(0.98, 0.80, 0.08);
          m.outlineWidth = 0.035;
        } else if (k !== piezaHoverIdx) {
          m.renderOutline = false;
        }
      });
    });

    const hintEl = document.getElementById("selector-hint");
    if (hintEl) {
      if (selItem.montada && !selItem.desprendida) {
        hintEl.textContent = `✅ [${selItem.cfg.code}] ya está montada. Selecciona otra o haz clic en la lista para desmontarla.`;
      } else {
        hintEl.textContent = `🧰 [${selItem.cfg.code}] está en el catálogo. Elige su variante .glb y pulsa "Montar" o [E].`;
      }
    }

    actualizarGuiaHolografica();

    document.getElementById("ficha-categoria").textContent = selItem.cfg.categoria;
    document.getElementById("ficha-titulo").textContent = `[${selItem.cfg.code}] ${selItem.cfg.nombre}`;
    document.getElementById("ficha-descripcion").textContent = selItem.cfg.descripcion;
    document.getElementById("ficha-datos").innerHTML = `
      <div><span>Material:</span> <b>${selItem.cfg.material}</b></div>
      <div><span>Masa / Aero:</span> <b>${selItem.cfg.masa} kg • ΔCd ${selItem.cfg.deltaCd >= 0 ? '+' : ''}${selItem.cfg.deltaCd}</b></div>
      <div><span>Estado:</span> <b>${selItem.montada && !selItem.desprendida ? "Ensamblada en vehículo ✓" : "Seleccionada en mesa (Arrastra al chasis)"}</b></div>
    `;

    if (notificar && !selItem.montada) {
      mostrarToast(`🎯 Seleccionada [${selItem.cfg.code}] ${selItem.cfg.nombre}: agárrala en la mesa y arrástrala hasta su guía en el carro.`);
    }
  }

  if (selectPiezaUI) {
    selectPiezaUI.addEventListener("change", (e) => {
      const idx = parseInt(e.target.value, 10);
      if (!Number.isNaN(idx)) {
        seleccionarPieza(idx, true);
      }
    });
  }

  updateLoadingProgress(96, "Acoplando motor físico real, STEAM y persistencia...");
  const physics = new SolarVehiclePhysics({
    forwardAxis: "x",
    wheelbase: 2.70,
    trackWidth: 1.56,
    wheelRadius: 0.28 * CAR_SCALE,
    baseCd: 0.145,
    baseFrontalArea: 0.42,
    position: new Vector3(GARAGE_X, 0.06, GARAGE_Z)
  });

  const progressMgr = new ProgressManager();

  const steam = new SteamManager({
    onStateChange: () => {
      actualizarBarraSTEAM();
      progressMgr.saveToStorage(piezasEstado, steam, physics, false);
    },
    onGearRatioChange: (N) => {
      physics.gearRatio = N;
    },
    onCarroceriaChange: (concept, cdA, colorHex) => {
      physics.setBodyworkCdA(cdA);
      const col = Color3.FromHexString(colorHex);
      carroceriaMats.forEach((m) => { m.albedoColor = col; });
      actualizarBarraSTEAM();
    },
    onBmsChange: (vMax, vMin, regenRatio) => {
      physics.setBmsConfig(vMax, vMin, regenRatio);
      actualizarBarraSTEAM();
    },
    onSolarChange: (irrad, angleDeg, cellTemp) => {
      physics.setSolarEnvironment(irrad, angleDeg, cellTemp);
      luzSol.direction = new Vector3(
        -Math.cos((angleDeg * Math.PI) / 180) * 0.45,
        -Math.max(0.25, Math.sin((angleDeg * Math.PI) / 180)),
        -0.35
      );
      actualizarBarraSTEAM();
    }
  });

  function syncPhysicsFromAssembledParts() {
    const intactas = piezasEstado.filter((p) => p.montada && !p.desprendida);
    const masaTotal = intactas.reduce((acc, p) => acc + (p.cfg.masa || 0), 65);
    const potSolarTotal = intactas.reduce((acc, p) => acc + (p.cfg.potenciaSolar || 0), 0);
    const pBat = intactas.find((p) => p.cfg.id === 12);
    const pBatAux = intactas.find((p) => p.cfg.id === 29);

    const pMotor = intactas.find((p) => p.cfg.id === 11);
    const pInv = intactas.find((p) => p.cfg.id === 25);
    const pCool = intactas.find((p) => p.cfg.id === 26);
    if (pMotor) {
      physics.maxTorque = pMotor.cfg.maxTorque || 82.0;
      physics.maxMotorPower = pMotor.cfg.maxMotorPower || 4000.0;
    }
    if (pInv && pInv.cfg.inverterEfficiency) {
      physics.inverterEfficiency = pInv.cfg.inverterEfficiency;
    }
    if (pCool && pCool.cfg.motorThermalResistance) {
      physics.motorThermalResistance = pCool.cfg.motorThermalResistance;
    }

    physics.setVehicleSpecs({
      mass: masaTotal,
      capacityKwh: (pBat ? pBat.cfg.capacidadBat : 5.2) + (pBatAux ? pBatAux.cfg.capacidadBat : 0),
      panelArea: potSolarTotal > 0 ? (potSolarTotal / 237.5) : 0.0,
      hasSolarPanels: potSolarTotal > 0
    });

    physics.clearAssembledAeroParts();
    intactas.forEach((p) => {
      physics.updateAssembledAeroPart(p.cfg.id, p.cfg.deltaCd || 0, p.cfg.deltaAf || 0);
    });
  }

  // Plano virtual horizontal a altura de trabajo para arrastrar libremente en 3D
  const dragPlaneMesh = MeshBuilder.CreateGround("dragPlaneVirtual", { width: 80, height: 80 }, scene);
  dragPlaneMesh.position.set(GARAGE_X, 0.92, GARAGE_Z);
  dragPlaneMesh.isVisible = false;
  dragPlaneMesh.isPickable = false;

  let piezaHoverIdx = -1;
  let pointerDownPos = null;
  let piezaArrastradaIdx = -1;
  let dragGrabOffsetLocal = Vector3.Zero();
  let dragEnZonaEncaje = false;
  const SNAP_RADIUS_METERS = 0.95;

  function actualizarHudArrastre(activo, enZona, cfg) {
    const hud = document.getElementById("drag-snap-hud");
    const txt = document.getElementById("drag-snap-text");
    if (!hud || !txt) return;
    if (!activo) {
      hud.classList.add("hidden");
      hud.classList.remove("in-snap");
      return;
    }
    hud.classList.remove("hidden");
    if (enZona) {
      hud.classList.add("in-snap");
      txt.textContent = `✅ ¡En posición exacta! Suelta el clic para montar [${cfg.code}] ${cfg.nombre}`;
    } else {
      hud.classList.remove("in-snap");
      txt.textContent = `✋ Arrastrando [${cfg.code}] ${cfg.nombre} — Llévala hasta su silueta en el carro`;
    }
  }

  scene.onPointerObservable.add((pointerInfo) => {
    switch (pointerInfo.type) {
      case 4: { // POINTERMOVE
        if (piezaArrastradaIdx !== -1) {
          const item = piezasEstado[piezaArrastradaIdx];
          if (!item.montada && !item.desprendida) {
            const planePick = scene.pick(scene.pointerX, scene.pointerY, (m) => m === dragPlaneMesh);
            if (planePick && planePick.hit && planePick.pickedPoint) {
              const localPt = Vector3.TransformCoordinates(
                planePick.pickedPoint,
                Matrix.Invert(autoRaiz.getWorldMatrix())
              );
              // Mantener la pieza centrada bajo el cursor en XZ y elevada ligeramente al cargarla
              item.pivot.position.x = localPt.x - item.mountCenterLocal.x;
              item.pivot.position.y = Math.max(0.28, 0.55 - item.mountCenterLocal.y * 0.35);
              item.pivot.position.z = localPt.z - item.mountCenterLocal.z;
              item.targetPos.copyFrom(item.pivot.position);

              // Distancia 3D entre el centro actual de la pieza y su posición exacta en el auto (pivot = 0,0,0)
              const distEncaje = item.pivot.position.length();
              dragEnZonaEncaje = distEncaje <= SNAP_RADIUS_METERS;
              item.ghostMeshes.forEach((gm) => {
                gm.material = dragEnZonaEncaje ? matHologramaSnap : matHolograma;
              });
              actualizarHudArrastre(true, dragEnZonaEncaje, item.cfg);
            }
          }
          return;
        }

        const pick = scene.pick(scene.pointerX, scene.pointerY, (m) => m.isPickable && m.metadata && (m.metadata.piezaIndex !== undefined || m.metadata.esHerramienta));
        const newHover = (pick && pick.hit && pick.pickedMesh.metadata.piezaIndex !== undefined) ? pick.pickedMesh.metadata.piezaIndex : -1;
        if (newHover !== piezaHoverIdx) {
          if (piezaHoverIdx !== -1) {
            const prevItem = piezasEstado[piezaHoverIdx];
            prevItem.meshes.forEach((m) => {
              if (piezaHoverIdx === piezaSeleccionadaIdx && !prevItem.montada) {
                m.renderOutline = true;
                m.outlineColor = new Color3(0.98, 0.80, 0.08);
                m.outlineWidth = 0.035;
              } else {
                m.renderOutline = false;
              }
            });
          }
          piezaHoverIdx = newHover;
          if (piezaHoverIdx !== -1) {
            piezasEstado[piezaHoverIdx].meshes.forEach((m) => {
              m.renderOutline = true;
              m.outlineColor = new Color3(0.22, 0.85, 1.0);
              m.outlineWidth = 0.035;
            });
            canvas.style.cursor = piezasEstado[piezaHoverIdx].montada ? "pointer" : "grab";
          } else {
            canvas.style.cursor = "grab";
          }
        }
        break;
      }

      case 1: { // POINTERDOWN
        vehicleAudio.init();
        pointerDownPos = { x: scene.pointerX, y: scene.pointerY };
        const pick = scene.pick(scene.pointerX, scene.pointerY, (m) => m.isPickable && m.metadata && (m.metadata.piezaIndex !== undefined || m.metadata.esHerramienta));
        if (pick && pick.hit) {
          if (pick.pickedMesh.metadata.esHerramienta) {
            const meta = pick.pickedMesh.metadata;
            const cat = meta.category === "seguridad" ? "🦺 Seguridad" : "🔧 Herramienta";
            mostrarToast(`${cat}: ${meta.label || meta.name} (Taller UPV)`);
            return;
          }
          const idx = pick.pickedMesh.metadata.piezaIndex;
          seleccionarPieza(idx, false);
          if (!piezasEstado[idx].montada && !piezasEstado[idx].desprendida && !steam.isTeacherMode) {
            piezaArrastradaIdx = idx;
            dragEnZonaEncaje = false;
            dragPlaneMesh.isPickable = true;
            canvas.style.cursor = "grabbing";
            camOrbital.detachControl();
            actualizarGuiaHolografica();
            actualizarHudArrastre(true, false, piezasEstado[idx].cfg);
          }
        }
        break;
      }

      case 2: { // POINTERUP
        if (piezaArrastradaIdx !== -1) {
          const item = piezasEstado[piezaArrastradaIdx];
          const distClick = pointerDownPos ? Math.hypot(scene.pointerX - pointerDownPos.x, scene.pointerY - pointerDownPos.y) : 0;
          const distEncaje = item.pivot.position.length();

          item.ghostMeshes.forEach((gm) => { gm.material = matHolograma; });
          dragPlaneMesh.isPickable = false;
          actualizarHudArrastre(false, false, item.cfg);

          if (distClick >= 8 && distEncaje <= SNAP_RADIUS_METERS) {
            // ¡Soltada en su lugar! Se monta en el vehículo
            moverPieza(piezaArrastradaIdx, true);
            const sigNoMontada = piezasEstado.findIndex((p) => !p.montada);
            if (sigNoMontada !== -1) seleccionarPieza(sigNoMontada, false);
          } else {
            // Si solo hizo clic sin arrastrar o la soltó fuera de su lugar, regresa a su mesa y permanece seleccionada
            item.targetPos = getMesaLocalPos(item.cfg);
            if (distClick < 8) {
              mostrarToast(`🎯 [${item.cfg.code}] ${item.cfg.nombre} seleccionada. Mantén clic y arrástrala hasta su silueta en el chasis.`);
            } else {
              mostrarToast(`↩️ Suelta [${item.cfg.code}] sobre su silueta verde en el carro para encajarla.`);
            }
          }

          piezaArrastradaIdx = -1;
          dragEnZonaEncaje = false;
          canvas.style.cursor = "grab";
          if (idxCamara === 0) camOrbital.attachControl(canvas, true);
          pointerDownPos = null;
          return;
        }

        if (pointerDownPos) {
          const distClick = Math.hypot(scene.pointerX - pointerDownPos.x, scene.pointerY - pointerDownPos.y);
          if (distClick < 6) {
            const pick = scene.pick(scene.pointerX, scene.pointerY, (m) => m.isPickable && m.metadata && m.metadata.piezaIndex !== undefined);
            if (pick && pick.hit) {
              const idx = pick.pickedMesh.metadata.piezaIndex;
              seleccionarPieza(idx, true);
            }
          }
          pointerDownPos = null;
        }
        break;
      }
    }
  });

  let integridad = 100;
  let explotado = false;
  let reinicioTimer = null;
  let currentRoll = 0;
  let currentPitch = 0;
  let currentRideHeight = 0.06;

  function calcularEstadoMecanico() {
    const fl = piezasEstado.find((p) => p.cfg.ruedaPos === "FL");
    const fr = piezasEstado.find((p) => p.cfg.ruedaPos === "FR");
    const rl = piezasEstado.find((p) => p.cfg.ruedaPos === "RL");
    const rr = piezasEstado.find((p) => p.cfg.ruedaPos === "RR");

    const flOk = fl && fl.montada && !fl.desprendida;
    const frOk = fr && fr.montada && !fr.desprendida;
    const rlOk = rl && rl.montada && !rl.desprendida;
    const rrOk = rr && rr.montada && !rr.desprendida;

    const ruedasOk = [flOk, frOk, rlOk, rrOk].filter(Boolean).length;
    const ruedasFaltantes = 4 - ruedasOk;
    const piezasIntactas = piezasEstado.filter((p) => p.montada && !p.desprendida).length;
    const piezasPerdidas = PIEZAS_DATA.length - piezasIntactas;

    let targetRoll = 0;
    let targetPitch = 0;
    let targetHeight = 0.06;

    if (!flOk) { targetRoll += 0.11; targetPitch -= 0.06; }
    if (!frOk) { targetRoll -= 0.11; targetPitch -= 0.06; }
    if (!rlOk) { targetRoll += 0.11; targetPitch += 0.06; }
    if (!rrOk) { targetRoll -= 0.11; targetPitch += 0.06; }

    if (ruedasFaltantes > 0) {
      targetHeight = Math.max(-0.08, 0.06 - ruedasFaltantes * 0.038);
    }

    let factorVelocidad = 0.35 + 0.65 * (piezasIntactas / PIEZAS_DATA.length);
    factorVelocidad *= (0.45 + 0.55 * (integridad / 100));
    if (ruedasFaltantes > 0) {
      factorVelocidad *= Math.max(0.28, 1.0 - ruedasFaltantes * 0.22);
    }

    let sesgoDireccion = 0;
    if (!flOk) sesgoDireccion += 0.011;
    if (!frOk) sesgoDireccion -= 0.011;
    if (!rlOk) sesgoDireccion += 0.007;
    if (!rrOk) sesgoDireccion -= 0.007;

    let factorGiro = 1.0;
    if (!flOk || !frOk) factorGiro *= 0.58;
    if (!flOk && !frOk) factorGiro *= 0.35;

    return {
      ruedasOk, ruedasFaltantes, piezasPerdidas,
      targetRoll, targetPitch, targetHeight,
      factorVelocidad, sesgoDireccion, factorGiro
    };
  }

  function actualizarUIIntegridad() {
    const pct = Math.max(0, Math.round(integridad));
    const valEl = document.getElementById("valor-integridad");
    const fillEl = document.getElementById("integridad-fill");
    const estadoEl = document.getElementById("estado-danos");
    const btnReparar = document.getElementById("btn-reparar");

    const mec = calcularEstadoMecanico();
    valEl.textContent = `${pct}%`;
    fillEl.style.width = `${pct}%`;

    const velPorcentaje = Math.round(mec.factorVelocidad * 100);

    if (explotado || pct <= 0) {
      valEl.style.color = "#ef4444";
      estadoEl.textContent = "💥 VEHÍCULO DESTRUIDO — Reiniciando en Taller...";
      estadoEl.style.color = "#fca5a5";
      psHumo.emitRate = 95;
    } else if (mec.ruedasFaltantes > 0) {
      valEl.style.color = "#f97316";
      estadoEl.textContent = `⚠ ${mec.ruedasFaltantes} llanta(s) caída(s): Auto desnivelado • Potencia ${velPorcentaje}%`;
      estadoEl.style.color = "#fdba74";
      psHumo.emitRate = 40;
    } else if (pct < 100 || mec.piezasPerdidas > 0) {
      valEl.style.color = "#facc15";
      estadoEl.textContent = `⚠ ${mec.piezasPerdidas} pieza(s) perdida(s) • Rendimiento ${velPorcentaje}%`;
      estadoEl.style.color = "#fde047";
      psHumo.emitRate = pct < 55 ? 25 : 0;
    } else {
      valEl.style.color = "#4ade80";
      estadoEl.textContent = "4 ruedas intactas • Estabilidad 100%";
      estadoEl.style.color = "#94a3b8";
      psHumo.emitRate = 0;
    }

    physics.setMechanicalHealth({
      driveFactor: mec.factorVelocidad,
      gripFactor: mec.factorGiro
    });

    const hayDesprendidas = piezasEstado.some((p) => p.desprendida);
    if (pct < 100 || hayDesprendidas || explotado) {
      btnReparar.classList.remove("hidden");
    } else {
      btnReparar.classList.add("hidden");
    }
  }

  function desprenderPiezaPorChoque(item, intensidad) {
    if (!item.montada || item.desprendida) return;
    item.desprendida = true;
    item.li.classList.remove("montada");
    item.li.classList.add("danada");
    item.li.querySelector(".estado-dot").textContent = "Rota 💥";

    const worldPos = item.pivot.getAbsolutePosition().clone();
    item.pivot.parent = null;
    item.pivot.position.copyFrom(worldPos);

    const spread = 0.08 + intensidad * 0.14;
    item.velFisica = new Vector3(
      (Math.random() - 0.5) * spread * 2.2,
      0.14 + Math.random() * 0.18 * (1 + intensidad),
      (Math.random() - 0.5) * spread * 2.2
    );
    item.rotFisica = new Vector3(
      (Math.random() - 0.5) * 0.15,
      (Math.random() - 0.5) * 0.15,
      (Math.random() - 0.5) * 0.15
    );

    syncPhysicsFromAssembledParts();
  }

  function detonarExplosionVehiculo() {
    if (explotado) return;
    explotado = true;
    integridad = 0;
    physics.velocity = 0;

    psExplosion.emitRate = 850;
    setTimeout(() => { psExplosion.emitRate = 0; }, 550);

    piezasEstado.forEach((p) => {
      if (p.montada && !p.desprendida) {
        desprenderPiezaPorChoque(p, 2.2);
      }
    });

    actualizarUIIntegridad();
    mostrarToast("💥 ¡EXPLOSIÓN POR IMPACTO CRÍTICO! Reiniciando en el garaje en 4s (o pulsa [T]).");

    clearTimeout(reinicioTimer);
    reinicioTimer = setTimeout(() => {
      repararYReiniciarAuto();
    }, 4200);
  }

  function aplicarDanoColision(velKmh, nombreObstaculo) {
    if (velKmh < 8) return;
    const dano = Math.min(100, Math.round((velKmh - 6) * 0.95));
    integridad = Math.max(0, integridad - dano);

    psExplosion.emitRate = 280;
    setTimeout(() => { if (!explotado) psExplosion.emitRate = 0; }, 180);

    if (integridad <= 0) {
      detonarExplosionVehiculo();
      return;
    }

    const candidatas = piezasEstado.filter((p) => p.montada && !p.desprendida && p.cfg.desprendible);
    const numRomper = dano >= 35 ? 2 : 1;
    let avisoExtra = "";
    for (let k = 0; k < numRomper && candidatas.length > 0; k++) {
      const randIdx = Math.floor(Math.random() * candidatas.length);
      const elegida = candidatas.splice(randIdx, 1)[0];
      desprenderPiezaPorChoque(elegida, dano / 42.0);
      if (elegida.cfg.ruedaPos) {
        avisoExtra = ` ¡Se salió ${elegida.cfg.nombre} (auto desnivelado)!`;
      }
    }

    actualizarUIIntegridad();
    actualizarProgresoYUI(null);
    mostrarToast(`💥 Choque con ${nombreObstaculo} a ${Math.round(velKmh)} km/h (-${dano}%).${avisoExtra}`);
  }

  function repararYReiniciarAuto() {
    clearTimeout(reinicioTimer);
    explotado = false;
    integridad = 100;
    vistaExplosion = false;
    currentRoll = 0;
    currentPitch = 0;
    currentRideHeight = 0.06;

    physics.resetVehicle(new Vector3(GARAGE_X, 0.06, GARAGE_Z));
    autoRaiz.position.set(GARAGE_X, 0.06, GARAGE_Z);
    autoRaiz.rotation.set(0, 0, 0);

    piezasEstado.forEach((p) => {
      p.desprendida = false;
      p.velFisica = Vector3.Zero();
      p.rotFisica = Vector3.Zero();
      p.pivot.parent = autoRaiz;
      p.pivot.rotation.set(0, 0, 0);
      if (p.wheelSteerNode) p.wheelSteerNode.rotation.set(0, 0, 0);
      if (p.wheelSpinNode) p.wheelSpinNode.rotation.set(0, 0, 0);

      if (p.montada) {
        p.pivot.setEnabled(true);
        p.pivot.position.set(0, 0, 0);
        p.targetPos.set(0, 0, 0);
        p.li.classList.remove("danada");
        p.li.classList.add("montada");
        p.li.querySelector(".estado-dot").textContent = "Montada ✓";
        const mb = p.li.querySelector(".pieza-mount-btn");
        if (mb) mb.textContent = "✖ Quitar";
      } else {
        p.pivot.setEnabled(false);
        p.pivot.position.copyFrom(p.cfg.offsetExplosion.scale(0.55));
        p.targetPos.copyFrom(p.cfg.offsetExplosion.scale(0.55));
        p.li.classList.remove("danada", "montada");
        p.li.querySelector(".estado-dot").textContent = "En catálogo";
        const mb = p.li.querySelector(".pieza-mount-btn");
        if (mb) mb.textContent = "➕ Montar";
      }
    });

    syncPhysicsFromAssembledParts();
    activarCamara(0);
    camOrbital.target = new Vector3(GARAGE_X, 0.55, GARAGE_Z);
    actualizarUIIntegridad();
    actualizarProgresoYUI(null);
    mostrarToast("🔧 Auto Solar UPV reparado y nivelado al 100% en el garaje.");
  }

  document.getElementById("btn-reparar").addEventListener("click", repararYReiniciarAuto);
  document.getElementById("btn-repair-footer").addEventListener("click", repararYReiniciarAuto);

  function actualizarGuiaHolografica() {
    const idxObjetivo = (piezaArrastradaIdx !== -1)
      ? piezaArrastradaIdx
      : (!piezasEstado[piezaSeleccionadaIdx]?.montada
          ? piezaSeleccionadaIdx
          : piezasEstado.findIndex((p) => !p.montada));
    piezasEstado.forEach((p, idx) => {
      const esObjetivo = (idx === idxObjetivo);
      p.li.classList.toggle("siguiente", esObjetivo);
      p.ghost.setEnabled(guiaHolograficaActiva && esObjetivo && !p.montada);
    });
  }

  function actualizarBarraSTEAM() {
    const phases = ["M", "S", "E", "T", "A"];
    phases.forEach((p) => {
      const btn = document.getElementById(`pill-${p}`);
      if (!btn) return;
      btn.classList.remove("active", "unlocked", "completed");
      if (steam.progress[p].completed) btn.classList.add("completed");
      else if (steam.progress[p].unlocked) btn.classList.add("unlocked");
      if (steam.currentPhase === p) btn.classList.add("active");
    });
  }

  function actualizarProgresoYUI(itemActiva) {
    const montadasCount = piezasEstado.filter((p) => p.montada && !p.desprendida).length;
    document.getElementById("contador-piezas").textContent = `${montadasCount} / ${PIEZAS_DATA.length}`;
    document.getElementById("progress-fill").style.width = `${(montadasCount / PIEZAS_DATA.length) * 100}%`;

    steam.progress.E.assembledCount = montadasCount;

    if (itemActiva) {
      document.getElementById("ficha-categoria").textContent = itemActiva.cfg.categoria;
      document.getElementById("ficha-titulo").textContent = `[${itemActiva.cfg.code}] ${itemActiva.cfg.nombre}`;
      document.getElementById("ficha-descripcion").textContent = itemActiva.cfg.descripcion;
      document.getElementById("ficha-datos").innerHTML = `
        <div><span>Material:</span> <b>${itemActiva.cfg.material}</b></div>
        <div><span>Masa / Aero:</span> <b>${itemActiva.cfg.masa} kg • ΔCd ${itemActiva.cfg.deltaCd >= 0 ? '+' : ''}${itemActiva.cfg.deltaCd}</b></div>
        <div><span>Estado:</span> <b>${itemActiva.montada && !itemActiva.desprendida ? "Ensamblada en vehículo ✓" : "Sobre mesa de trabajo"}</b></div>
      `;
    }

    document.getElementById("telem-cda").innerText = physics.cdA.toFixed(3);
    document.getElementById("telem-mass").innerText = Math.round(physics.mass);

    actualizarGuiaHolografica();
    actualizarBarraSTEAM();

    const todasEnsambladas = piezasEstado.every((p) => p.montada);
    if (todasEnsambladas && !vistaExplosion && !explotado) {
      alternarPorton(true);
    }
  }

  function recalcularDestinos() {
    piezasEstado.forEach((p) => {
      if (p.desprendida) return;
      if (!p.montada) {
        p.targetPos = p.cfg.offsetExplosion.scale(0.55);
      } else if (vistaExplosion) {
        p.targetPos = p.cfg.offsetExplosion.clone();
      } else {
        p.targetPos = Vector3.Zero();
      }
    });
  }

  function moverPieza(idx, montar, skipSave = false) {
    if (steam.isTeacherMode) {
      alert("⚠️ Modo Profesor activo: Solo lectura habilitada.");
      return;
    }
    const item = piezasEstado[idx];
    if (!item || (item.montada === montar && !item.desprendida)) return;

    vehicleAudio.playAssemblyClick();

    if (item.desprendida) {
      item.desprendida = false;
      item.pivot.parent = autoRaiz;
      item.pivot.rotation.set(0, 0, 0);
      item.li.classList.remove("danada");
    }

    if (!montar && Math.hypot(autoRaiz.position.x - GARAGE_X, autoRaiz.position.z - GARAGE_Z) > 1.2) {
      physics.resetVehicle(new Vector3(GARAGE_X, 0.06, GARAGE_Z));
      autoRaiz.position.set(GARAGE_X, 0.06, GARAGE_Z);
      autoRaiz.rotation.set(0, 0, 0);
      activarCamara(0);
    }

    if (idxCamara === 0) {
      camOrbital.target = new Vector3(GARAGE_X, 0.55, GARAGE_Z);
    }

    item.montada = montar;
    item.pivot.setEnabled(montar);
    if (montar) {
      item.pivot.position.copyFrom(item.cfg.offsetExplosion.scale(0.55));
    }
    item.li.classList.toggle("montada", montar);
    const dotEl = item.li.querySelector(".estado-dot");
    if (dotEl) dotEl.textContent = montar ? "Montada ✓" : "En catálogo";
    const mBtn = item.li.querySelector(".pieza-mount-btn");
    if (mBtn) mBtn.textContent = montar ? "✖ Quitar" : "➕ Montar";

    syncPhysicsFromAssembledParts();
    recalcularDestinos();

    const montadasCount = piezasEstado.filter((p) => p.montada && !p.desprendida).length;
    if (montadasCount >= piezasEstado.length) {
      steam.unlockNextPhase("E");
    }

    actualizarProgresoYUI(item);
    actualizarUIIntegridad();

    if (!skipSave) {
      progressMgr.saveToStorage(piezasEstado, steam, physics, true);
    }

    if (piezasEstado.every((p) => p.montada && !p.desprendida) && !vistaExplosion) {
      mostrarToast("🏁 ¡Auto armado (36/36)! Portón abierto: pulsa [W] para salir al Circuito F1 UPV Solar GP.");
    }
  }

  function togglePieza(idx) {
    moverPieza(idx, !piezasEstado[idx].montada);
  }

  function alternarVistaExplosion() {
    const montadasCount = piezasEstado.filter((p) => p.montada).length;
    if (montadasCount === 0) {
      mostrarToast("Monta al menos algunas piezas primero para activar la Vista Explosión.");
      return;
    }
    vistaExplosion = !vistaExplosion;
    recalcularDestinos();
    actualizarProgresoYUI(null);
    mostrarToast(vistaExplosion ? "Vista Explosión CAD: ACTIVADA" : "Vista Explosión: DESACTIVADA");
  }

  const savedAssembly = progressMgr.loadFromStorage();
  if (savedAssembly) {
    progressMgr.applyState(savedAssembly, piezasEstado, steam, physics, autoRaiz);
    syncPhysicsFromAssembledParts();
  }
  const primeraPendiente = piezasEstado.findIndex((p) => !p.montada);
  seleccionarPieza(primeraPendiente !== -1 ? primeraPendiente : 0, false);
  actualizarProgresoYUI(piezasEstado[piezaSeleccionadaIdx]);
  actualizarUIIntegridad();

  document.getElementById("btn-montar-todo").addEventListener("click", () => {
    if (steam.isTeacherMode) { alert("⚠️ Modo Profesor (Lectura)"); return; }
    vistaExplosion = false;
    piezasEstado.forEach((_, idx) => setTimeout(() => moverPieza(idx, true, idx < PIEZAS_DATA.length - 1), idx * 55));
  });

  document.getElementById("btn-desmontar-todo").addEventListener("click", () => {
    if (steam.isTeacherMode) { alert("⚠️ Modo Profesor (Lectura)"); return; }
    steam.confirmReset(() => {
      vistaExplosion = false;
      for (let i = piezasEstado.length - 1; i >= 0; i--) {
        setTimeout(() => moverPieza(i, false, i > 0), (PIEZAS_DATA.length - 1 - i) * 35);
      }
    });
  });

  document.getElementById("btn-explosion").addEventListener("click", alternarVistaExplosion);

  document.getElementById("btn-instalar-sig").addEventListener("click", () => {
    const objetivo = !piezasEstado[piezaSeleccionadaIdx]?.montada
      ? piezaSeleccionadaIdx
      : piezasEstado.findIndex((p) => !p.montada);
    if (objetivo !== -1) {
      moverPieza(objetivo, true);
      const sig = piezasEstado.findIndex((p) => !p.montada);
      if (sig !== -1) seleccionarPieza(sig, false);
    }
  });
  document.getElementById("btn-quitar-ult").addEventListener("click", () => {
    for (let i = piezasEstado.length - 1; i >= 0; i--) {
      if (piezasEstado[i].montada) { moverPieza(i, false); break; }
    }
  });
  document.getElementById("btn-holograma").addEventListener("click", () => {
    guiaHolograficaActiva = !guiaHolograficaActiva;
    actualizarGuiaHolografica();
    mostrarToast(guiaHolograficaActiva ? "Guía Holográfica: ACTIVADA" : "Guía Holográfica: OCULTA");
  });
  document.getElementById("btn-porton").addEventListener("click", () => alternarPorton());
  document.getElementById("btn-camara").addEventListener("click", () => activarCamara(idxCamara + 1));

  ["M", "S", "E", "T", "A"].forEach((phaseKey) => {
    document.getElementById(`pill-${phaseKey}`).addEventListener("click", () => steam.openPhaseModal(phaseKey));
  });
  document.getElementById("btn-curriculum").addEventListener("click", () => steam.openCurriculumModal());

  document.getElementById("btn-toggle-role").addEventListener("click", () => {
    steam.setTeacherMode(!steam.isTeacherMode);
    const btn = document.getElementById("btn-toggle-role");
    if (steam.isTeacherMode) {
      btn.innerText = "👨‍🏫 " + t("buttons.teacher_mode", "Profesor (Lectura)");
      btn.classList.add("teacher");
    } else {
      btn.innerText = "👨‍🎓 " + t("buttons.student_mode", "Alumno");
      btn.classList.remove("teacher");
    }
  });

  document.getElementById("btn-toggle-audio").addEventListener("click", () => {
    vehicleAudio.init();
    vehicleAudio.isMuted = !vehicleAudio.isMuted;
    const btn = document.getElementById("btn-toggle-audio");
    if (vehicleAudio.isMuted) {
      btn.innerText = "🔇 Silencio";
      btn.classList.add("muted");
      if (vehicleAudio.masterGain) vehicleAudio.masterGain.gain.value = 0;
    } else {
      btn.innerText = "🔊 Audio";
      btn.classList.remove("muted");
      if (vehicleAudio.masterGain) vehicleAudio.masterGain.gain.value = 0.85;
    }
  });

  function aplicarTraduccionesUI() {
    document.getElementById("app-main-title").innerText = t("app_title", "Auto de Carreras Solar");
    document.getElementById("lbl-progress").innerText = t("progress", "Progreso de ensamblaje");
    document.getElementById("pill-M").innerText = "📐 " + t("phases.M", "M: Matemáticas");
    document.getElementById("pill-S").innerText = "☀️ " + t("phases.S", "S: Ciencia");
    document.getElementById("pill-E").innerText = "🛠️ " + t("phases.E", "E: Ingeniería");
    document.getElementById("pill-T").innerText = "💻 " + t("phases.T", "T: Tecnología");
    document.getElementById("pill-A").innerText = "🎨 " + t("phases.A", "A: Arte");
    document.getElementById("lbl-motor-pow").innerText = t("telemetry.power", "Motor BLDC") + ":";
    document.getElementById("lbl-solar-pow").innerText = t("telemetry.solar", "Cosecha Solar") + ":";
    document.getElementById("lbl-battery-soc").innerText = t("telemetry.battery", "Batería SoC") + ":";
    document.getElementById("lbl-regen").innerText = t("telemetry.regen", "Regeneración") + ":";
    document.getElementById("lbl-cda").innerText = t("telemetry.cda", "Arrastre Cd·A") + ":";
    document.getElementById("lbl-distance").innerText = t("telemetry.distance", "Distancia") + ":";
    document.getElementById("btn-montar-todo").innerText = t("buttons.assemble", "Ensamblar") + " [M]";
    document.getElementById("btn-desmontar-todo").innerText = t("buttons.disassemble_all", "Desarmar") + " [R]";
    const roleBtn = document.getElementById("btn-toggle-role");
    roleBtn.innerText = steam.isTeacherMode
      ? "👨‍🏫 " + t("buttons.teacher_mode", "Profesor")
      : "👨‍🎓 " + t("buttons.student_mode", "Alumno");
  }

  document.getElementById("btn-lang-toggle").addEventListener("click", () => {
    const next = getLanguage() === "es" ? "en" : "es";
    setLanguage(next);
    document.getElementById("btn-lang-toggle").innerText = `🌐 ${next.toUpperCase()}`;
    aplicarTraduccionesUI();
  });

  document.getElementById("btn-export-json").addEventListener("click", () => {
    progressMgr.exportJson(piezasEstado, steam, physics);
  });
  document.getElementById("btn-export-csv").addEventListener("click", () => {
    progressMgr.exportCsv(piezasEstado, steam, physics);
  });
  const inputImportJson = document.getElementById("input-import-json");
  document.getElementById("btn-import-json").addEventListener("click", () => inputImportJson.click());
  inputImportJson.addEventListener("change", (e) => {
    const file = e.target.files && e.target.files[0];
    if (file) {
      progressMgr.importFromJsonFile(file, (loadedState) => {
        progressMgr.applyState(loadedState, piezasEstado, steam, physics, autoRaiz);
        syncPhysicsFromAssembledParts();
        progressMgr.saveToStorage(piezasEstado, steam, physics, false);
        actualizarProgresoYUI(piezasEstado[0]);
        actualizarUIIntegridad();
      });
    }
    e.target.value = "";
  });

  const teclas = {};

  window.addEventListener("keydown", (e) => {
    vehicleAudio.init();
    const tag = document.activeElement ? document.activeElement.tagName : "";
    if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code) && tag !== "INPUT") {
      e.preventDefault();
      if (tag === "BUTTON") document.activeElement.blur();
    }
    const k = e.key.toLowerCase();
    teclas[k] = true;
    teclas[e.code] = true;

    if (k === "e") {
      const objetivo = !piezasEstado[piezaSeleccionadaIdx]?.montada
        ? piezaSeleccionadaIdx
        : piezasEstado.findIndex((p) => !p.montada);
      if (objetivo !== -1) {
        moverPieza(objetivo, true);
        const sig = piezasEstado.findIndex((p) => !p.montada);
        if (sig !== -1) seleccionarPieza(sig, false);
      }
    } else if (k === "q") {
      for (let i = piezasEstado.length - 1; i >= 0; i--) {
        if (piezasEstado[i].montada) { moverPieza(i, false); break; }
      }
    } else if (k === "x") {
      alternarVistaExplosion();
    } else if (k === "h") {
      guiaHolograficaActiva = !guiaHolograficaActiva;
      actualizarGuiaHolografica();
      mostrarToast(guiaHolograficaActiva ? "Guía Holográfica: ACTIVADA" : "Guía Holográfica: OCULTA");
    } else if (k === "g") {
      alternarPorton();
    } else if (k === "c") {
      activarCamara(idxCamara + 1);
    } else if (k === "m") {
      document.getElementById("btn-montar-todo").click();
    } else if (k === "r") {
      document.getElementById("btn-desmontar-todo").click();
    } else if (k === "t") {
      repararYReiniciarAuto();
    }
  });

  window.addEventListener("keyup", (e) => {
    teclas[e.key.toLowerCase()] = false;
    teclas[e.code] = false;
  });

  function detectarColisionConObjetos(nx, nz) {
    const r = 1.22 * CAR_SCALE;

    if (!portonAbierto && Math.abs(nx - 10.9) < r + 0.2 && Math.abs(nz) < 9.2) {
      return { choco: true, objeto: "Portón Cerrado del Garaje [G]" };
    }

    for (let i = 0; i < obstaculosAABB.length; i++) {
      const ob = obstaculosAABB[i];
      if (nx + r > ob.minX && nx - r < ob.maxX && nz + r > ob.minZ && nz - r < ob.maxZ) {
        return { choco: true, objeto: ob.nombre };
      }
    }

    return { choco: false, objeto: null };
  }

  let lastTime = performance.now();
  let avisoArmadoCooldown = 0;

  scene.onBeforeRenderObservable.add(() => {
    const now = performance.now();
    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;

    for (const p of piezasEstado) {
      if (p.desprendida) {
        p.pivot.position.addInPlace(p.velFisica);
        p.pivot.rotation.addInPlace(p.rotFisica);
        p.velFisica.y -= 0.014;
        p.velFisica.scaleInPlace(0.985);
        if (p.pivot.position.y < 0.08) {
          p.pivot.position.y = 0.08;
          p.velFisica.y *= -0.42;
          p.velFisica.x *= 0.72;
          p.velFisica.z *= 0.72;
          p.rotFisica.scaleInPlace(0.65);
        }
        continue;
      }

      if (piezaArrastradaIdx !== -1 && piezasEstado[piezaArrastradaIdx] === p) continue;

      const dist = Vector3.Distance(p.pivot.position, p.targetPos);
      if (dist > 0.003) {
        Vector3.LerpToRef(p.pivot.position, p.targetPos, 0.16, p.pivot.position);
      } else if (dist > 0) {
        p.pivot.position.copyFrom(p.targetPos);
      }
    }

    if (Math.abs(porton.position.y - portonTargetY) > 0.01) {
      porton.position.y += (portonTargetY - porton.position.y) * 0.1;
    }

    const todasEnsambladas = piezasEstado.every((p) => p.montada);
    const intentandoManejar = teclas["w"] || teclas["s"] || teclas["a"] || teclas["d"] || teclas["Space"];

    if (!todasEnsambladas && intentandoManejar) {
      if (now - avisoArmadoCooldown > 1800) {
        avisoArmadoCooldown = now;
        mostrarToast("¡Completa las 36 piezas del Auto Solar antes de conducir ([E] o [M])!");
      }
      return;
    }

    if (explotado) return;

    if (todasEnsambladas && vistaExplosion && intentandoManejar) {
      vistaExplosion = false;
      recalcularDestinos();
      actualizarProgresoYUI(null);
    }

    if (todasEnsambladas) {
      const mec = calcularEstadoMecanico();

      currentRoll += (mec.targetRoll - currentRoll) * 0.12;
      currentPitch += (mec.targetPitch - currentPitch) * 0.12;
      currentRideHeight += (mec.targetHeight - currentRideHeight) * 0.12;

      const enExterior = autoRaiz.position.x > 11.2;
      const factorSombraGaraje = enExterior ? 1.0 : (portonAbierto && autoRaiz.position.x > 5.0 ? 0.28 : 0.10);
      physics.setEnvironment({ shadowFraction: factorSombraGaraje });

      const throttle = teclas["w"] || teclas["arrowup"] ? 1.0 : 0.0;
      let brake = teclas[" "] || teclas["Space"] ? 1.0 : 0.0;
      let reverse = 0.0;

      if (teclas["s"] || teclas["arrowdown"]) {
        if (physics.velocity > 0.35) {
          brake = 1.0;
        } else {
          reverse = 1.0;
        }
      }

      let steer = 0.0;
      if (teclas["a"] || teclas["arrowleft"]) steer = -0.36 * mec.factorGiro;
      if (teclas["d"] || teclas["arrowright"]) steer = 0.36 * mec.factorGiro;

      physics.setInputs(throttle, brake, steer, reverse);
      const prevX = physics.position.x;
      const prevZ = physics.position.z;
      const telem = physics.update(dt);

      if (idxCamara === 0 && Math.abs(physics.velocity) > 0.8 && throttle > 0) {
        if (!portonAbierto) alternarPorton(true);
        activarCamara(1);
      }

      if (mec.ruedasFaltantes > 0 && Math.abs(physics.velocity) > 0.2) {
        const velRatio = Math.min(1.0, Math.abs(physics.velocity) / 10.0);
        physics.headingAngle += mec.sesgoDireccion * velRatio * Math.sign(physics.velocity);
      }

      const resCol = detectarColisionConObjetos(physics.position.x, physics.position.z);
      if (resCol.choco) {
        const impactKmh = telem.speedKmh;
        const bounceDir = physics.velocity >= 0 ? 1 : -1;
        physics.position.x = prevX - Math.cos(physics.headingAngle) * 0.24 * bounceDir;
        physics.position.z = prevZ + Math.sin(physics.headingAngle) * 0.24 * bounceDir;
        physics.velocity = -physics.velocity * 0.32;
        aplicarDanoColision(impactKmh, resCol.objeto);
      }

      autoRaiz.position.x = physics.position.x;
      autoRaiz.position.z = physics.position.z;
      autoRaiz.position.y = currentRideHeight;
      autoRaiz.rotation.y = physics.headingAngle;

      if (mec.ruedasFaltantes > 0 && Math.abs(physics.velocity) > 0.2) {
        const velRatio = Math.min(1.0, Math.abs(physics.velocity) / 10.0);
        const bamboleo = Math.sin(now * 0.022) * 0.025 * mec.ruedasFaltantes * velRatio;
        autoRaiz.rotation.x = currentRoll - physics.rollAngle + bamboleo;
        autoRaiz.rotation.z = currentPitch - physics.pitchAngle + Math.cos(now * 0.018) * 0.015 * velRatio;
      } else {
        autoRaiz.rotation.x = currentRoll - physics.rollAngle;
        autoRaiz.rotation.z = currentPitch - physics.pitchAngle;
      }

      camOrbital.target.copyFrom(autoAnchorMesh.getAbsolutePosition());

      const wheelAngSpeed = (physics.velocity / physics.wheelRadius) * dt;
      piezasEstado.forEach((p) => {
        if (p.montada && !p.desprendida && p.wheelSpinNode) {
          p.wheelSpinNode.rotation.z -= wheelAngSpeed;
          if ((p.cfg.ruedaPos === "FL" || p.cfg.ruedaPos === "FR") && p.wheelSteerNode) {
            p.wheelSteerNode.rotation.y = physics.steeringAngle;
          }
        }
      });

      if (physics.lateralSlip > 0.35 && Math.abs(physics.velocity) > 3) {
        if (!tireSmokePS.isStarted()) tireSmokePS.start();
      } else {
        if (tireSmokePS.isStarted()) tireSmokePS.stop();
      }

      vehicleAudio.update(telem, physics.lateralSlip);

      const modeLabel = document.getElementById("ui-mode-label");
      if (modeLabel) {
        modeLabel.innerText = enExterior ? "☀️ Avenida Campus UPV" : "🛠️ Garaje Solar UPV";
        modeLabel.style.color = enExterior ? "#facc15" : "#38bdf8";
      }

      document.getElementById("telem-speed").innerText = `${telem.signedSpeedKmh < -0.5 ? '-' : ''}${telem.speedKmh.toFixed(1)} km/h`;
      document.getElementById("telem-motor-pow").innerText = telem.motorPowerW.toString();
      document.getElementById("telem-motor-rpm").innerText = telem.motorRpm.toString();
      document.getElementById("telem-solar").innerText = telem.solarPowerW.toString();
      document.getElementById("telem-solar-zone").innerText = enExterior ? "(Sol Campus)" : "(Sombra Taller)";
      document.getElementById("telem-soc").innerText = telem.batterySoc.toFixed(1);
      document.getElementById("telem-voltage").innerText = telem.batteryVoltage.toFixed(1);
      document.getElementById("telem-cda").innerText = physics.cdA.toFixed(3);
      document.getElementById("telem-mass").innerText = Math.round(physics.mass);
      document.getElementById("telem-distance").innerText = telem.distanceM.toString();
      document.getElementById("g-long").innerText = `${telem.gForceLong >= 0 ? '+' : ''}${telem.gForceLong.toFixed(2)} g`;
      document.getElementById("g-lat").innerText = `${telem.gForceLat >= 0 ? '+' : ''}${telem.gForceLat.toFixed(2)} g`;
      document.getElementById("temp-bat").innerText = `${telem.batteryTempC.toFixed(1)}°C`;
      document.getElementById("temp-mot").innerText = `${telem.motorTempC.toFixed(1)}°C`;

      const leds = document.querySelectorAll(".rpm-led");
      const litCount = Math.round((telem.motorRpm / 4800) * leds.length);
      leds.forEach((led, idx) => {
        led.className = "rpm-led";
        if (idx < litCount) {
          if (idx < 6) led.classList.add("lit-green");
          else if (idx < 9) led.classList.add("lit-yellow");
          else led.classList.add("lit-red");
        }
      });

      const regenLabel = document.getElementById("telem-regen-status");
      if (regenLabel) {
        if (telem.regenActive) {
          regenLabel.innerText = `ACTIVO (+${telem.regenPowerW} W)`;
          regenLabel.style.color = "#4ade80";
        } else {
          regenLabel.innerText = "INACTIVO";
          regenLabel.style.color = "#94a3b8";
        }
      }

      if (physics.missionSuccess) {
        physics.missionSuccess = false;
        steam.showMissionModal(true, telem, () => repararYReiniciarAuto());
      } else if (physics.missionFailed) {
        physics.missionFailed = false;
        steam.showMissionModal(false, telem, () => repararYReiniciarAuto());
      }
    }
  });

  hideLoadingScreen();
  return scene;
};

createScene().then((scene) => {

  // =========================================================================
  // CAMBIO DINÁMICO DE VARIANTES DE PIEZA (MISMA FUNCIÓN, DISTINTAS SPECS)
  // =========================================================================
  async function cambiarVariantePieza(piezaIdx, varIdx) {
    const item = piezasEstado[piezaIdx];
    if (!item) return;
    const listaVar = PIEZAS_VARIANTES[item.cfg.id];
    if (!listaVar || !listaVar[varIdx]) return;
    const v = listaVar[varIdx];

    // Limpiar mallas y fantasmas previos del slot
    item.meshes.forEach((m) => { try { m.dispose(); } catch {} });
    item.ghostMeshes.forEach((gm) => { try { gm.dispose(); } catch {} });
    item.pivot.getChildren().forEach((c) => { try { c.dispose(); } catch {} });
    item.ghost.getChildren().forEach((c) => { try { c.dispose(); } catch {} });

    const prevPos = item.pivot.position.clone();
    item.pivot.position.set(0, 0, 0);

    // Actualizar metadatos y especificaciones de ingeniería del slot
    item.variantIndex = varIdx;
    item.cfg.nombre = v.nombre;
    item.cfg.descripcion = v.descripcion;
    item.cfg.material = v.material;
    item.cfg.masa = v.masa;
    item.cfg.deltaCd = v.deltaCd;
    item.cfg.deltaAf = v.deltaAf;
    item.cfg.potenciaSolar = v.potenciaSolar;
    item.cfg.capacidadBat = v.capacidadBat;
    item.cfg.archivos = v.archivos;
    if (v.maxTorque !== undefined) item.cfg.maxTorque = v.maxTorque;
    if (v.maxMotorPower !== undefined) item.cfg.maxMotorPower = v.maxMotorPower;
    if (v.inverterEfficiency !== undefined) item.cfg.inverterEfficiency = v.inverterEfficiency;
    if (v.motorThermalResistance !== undefined) item.cfg.motorThermalResistance = v.motorThermalResistance;

    const newMeshes = [];
    const newGhosts = [];
    const rootNodes = [];

    for (let s = 0; s < v.archivos.length; s++) {
      const sub = v.archivos[s];
      const result = await SceneLoader.ImportMeshAsync("", "./modelos/", sub.file, scene);
      const mat = new PBRMaterial(`mat_v_${item.cfg.id}_${varIdx}_${s}_${Date.now()}`, scene);
      mat.albedoColor = Color3.FromHexString(sub.color);
      mat.metallic = sub.metallic;
      mat.roughness = sub.roughness;
      if (sub.alpha) mat.alpha = sub.alpha;
      mat.backFaceCulling = false;

      if (v.useCarbonTex) {
        mat.albedoTexture = pbrLibrary.textures.carbon;
        mat.albedoColor = Color3.FromHexString(sub.color);
        mat.clearCoat.isEnabled = true;
        mat.clearCoat.intensity = 0.55;
      } else if (v.useSolarTex && s === 0) {
        mat.albedoTexture = pbrLibrary.textures.solar;
        mat.albedoColor = Color3.FromHexString(sub.color);
        mat.emissiveColor = Color3.FromHexString(sub.color).scale(0.18);
        mat.clearCoat.isEnabled = true;
        mat.clearCoat.intensity = 0.95;
      }

      result.meshes.forEach((m) => {
        if (!m.parent) {
          m.parent = item.pivot;
          rootNodes.push(m);
        }
        if (m.getTotalVertices && m.getTotalVertices() > 0) {
          m.material = mat;
          m.isPickable = true;
          m.metadata = { piezaIndex: piezaIdx };
          newMeshes.push(m);
          shadowGen.addShadowCaster(m);

          const ghostClone = m.clone(`ghostMesh_v_${item.cfg.id}_${varIdx}_${s}`);
          if (m.parent && m.parent !== item.pivot) {
            const ghostSubRoot = new TransformNode(`ghostRoot_v_${item.cfg.id}_${varIdx}_${s}`, scene);
            ghostSubRoot.parent = item.ghost;
            ghostSubRoot.scaling.copyFrom(m.parent.scaling);
            if (m.parent.rotationQuaternion) ghostSubRoot.rotationQuaternion = m.parent.rotationQuaternion.clone();
            ghostClone.parent = ghostSubRoot;
          } else {
            ghostClone.parent = item.ghost;
          }
          ghostClone.material = matHolograma;
          ghostClone.isPickable = false;
          newGhosts.push(ghostClone);
        }
      });
    }

    // Recalcular centro local de montaje
    let mountCenterLocal = Vector3.Zero();
    if (newMeshes.length > 0) {
      let minV = new Vector3(Infinity, Infinity, Infinity);
      let maxV = new Vector3(-Infinity, -Infinity, -Infinity);
      newMeshes.forEach((m) => {
        m.computeWorldMatrix(true);
        const bb = m.getBoundingInfo().boundingBox;
        const locMin = Vector3.TransformCoordinates(bb.minimumWorld, Matrix.Invert(autoRaiz.getWorldMatrix()));
        const locMax = Vector3.TransformCoordinates(bb.maximumWorld, Matrix.Invert(autoRaiz.getWorldMatrix()));
        minV = Vector3.Minimize(minV, locMin);
        maxV = Vector3.Maximize(maxV, locMax);
      });
      mountCenterLocal = minV.add(maxV).scale(0.5);
    }

    let wheelSteerNode = null;
    let wheelSpinNode = null;
    if (item.cfg.ruedaPos && newMeshes.length > 0) {
      const refMesh = newMeshes[0];
      refMesh.computeWorldMatrix(true);
      const hubCenter = Vector3.TransformCoordinates(
        refMesh.getBoundingInfo().boundingBox.centerWorld,
        Matrix.Invert(autoRaiz.getWorldMatrix())
      );
      wheelSteerNode = new TransformNode("wheelSteer_v_" + item.cfg.id, scene);
      wheelSteerNode.parent = item.pivot;
      wheelSteerNode.position.copyFrom(hubCenter);

      wheelSpinNode = new TransformNode("wheelSpin_v_" + item.cfg.id, scene);
      wheelSpinNode.parent = wheelSteerNode;

      const wheelOffsetNode = new TransformNode("wheelOffset_v_" + item.cfg.id, scene);
      wheelOffsetNode.parent = wheelSpinNode;
      wheelOffsetNode.position.copyFrom(hubCenter.scale(-1));

      rootNodes.forEach((rn) => { rn.parent = wheelOffsetNode; });
    }

    item.meshes = newMeshes;
    item.ghostMeshes = newGhosts;
    item.mountCenterLocal = mountCenterLocal;
    item.wheelSteerNode = wheelSteerNode;
    item.wheelSpinNode = wheelSpinNode;
    item.pivot.position.copyFrom(prevPos);
    item.pivot.setEnabled(item.montada || item.desprendida);
    const nomEl = item.li.querySelector(".pieza-nombre-txt");
    if (nomEl) nomEl.textContent = v.nombre;
    const selEl = item.li.querySelector(".pieza-var-select");
    if (selEl) selEl.value = String(varIdx);
    const metaEl = item.li.querySelector(".pieza-card-meta");
    if (metaEl) {
      const varsArr = PIEZAS_VARIANTES[item.cfg.id] || [];
      metaEl.innerHTML = `
        <span class="meta-chip">⚖️ ${v.masa} kg</span>
        <span class="meta-chip">🌬️ ΔCd ${v.deltaCd >= 0 ? "+" : ""}${v.deltaCd}</span>
        ${v.potenciaSolar ? `<span class="meta-chip solar">☀️ ${v.potenciaSolar}W</span>` : ""}
        ${v.capacidadBat ? `<span class="meta-chip bat">🔋 ${v.capacidadBat}kWh</span>` : ""}
        ${varsArr.length > 1 ? `<span class="meta-chip vars">${varsArr.length} opciones .glb</span>` : ""}
      `;
    }

    // Actualizar texto en lista y selector
    const spanNombre = item.li.querySelector(".pieza-left span:last-child");
    if (spanNombre) spanNombre.textContent = item.cfg.nombre;
    if (selectPiezaUI && selectPiezaUI.options[piezaIdx]) {
      selectPiezaUI.options[piezaIdx].textContent = `[${item.cfg.code}] ${item.cfg.nombre}`;
    }

    syncPhysicsFromAssembledParts();
    actualizarProgresoYUI(item);
    seleccionarPieza(piezaIdx, false);
    mostrarToast(`🔧 Variante aplicada: ${v.nombre} (${v.masa} kg)`);
  }

  // =========================================================================
  // MENÚ CATÁLOGO DE PIEZAS Y VARIANTES
  // =========================================================================
  let catalogoFiltroActivo = "variantes";
  const modalCatalogo = document.getElementById("modal-catalogo-piezas");
  const catalogoGrid = document.getElementById("catalogo-grid");

  function getGrupoCatalogo(idx) {
    if (idx < 12) return "chasis";
    if (idx < 27) return "motriz";
    return "aero";
  }

  function renderCatalogoModal() {
    if (!catalogoGrid) return;
    catalogoGrid.innerHTML = "";

    piezasEstado.forEach((item, idx) => {
      const vars = PIEZAS_VARIANTES[item.cfg.id];
      const tieneVars = !!(vars && vars.length > 1);
      const grupo = getGrupoCatalogo(idx);

      if (catalogoFiltroActivo === "variantes" && !tieneVars) return;
      if (catalogoFiltroActivo !== "todas" && catalogoFiltroActivo !== "variantes" && grupo !== catalogoFiltroActivo) return;

      const card = document.createElement("div");
      card.className = "cat-card" + (item.montada && !item.desprendida ? " montada" : "");

      const specsChips = [
        `<span class="cat-spec-chip">⚖️ ${item.cfg.masa} kg</span>`,
        `<span class="cat-spec-chip">🌬️ ΔCd ${item.cfg.deltaCd >= 0 ? "+" : ""}${item.cfg.deltaCd}</span>`
      ];
      if (item.cfg.potenciaSolar) specsChips.push(`<span class="cat-spec-chip">☀️ +${item.cfg.potenciaSolar} W</span>`);
      if (item.cfg.capacidadBat) specsChips.push(`<span class="cat-spec-chip">🔋 ${item.cfg.capacidadBat} kWh</span>`);
      if (item.cfg.maxTorque) specsChips.push(`<span class="cat-spec-chip">⚡ ${item.cfg.maxTorque} N·m</span>`);

      card.innerHTML = `
        <div class="cat-card-top">
          <span class="cat-card-code">#${item.cfg.code}</span>
          <span class="cat-card-status ${item.montada && !item.desprendida ? "ok" : ""}">
            ${item.montada && !item.desprendida ? "✓ Montada" : "En catálogo"}
          </span>
        </div>
        <div class="cat-card-title">${item.cfg.nombre}</div>
        <div class="cat-card-desc">${item.cfg.descripcion}</div>
        <div class="cat-specs-row">${specsChips.join("")}</div>
      `;

      if (tieneVars) {
        const pillsWrap = document.createElement("div");
        pillsWrap.className = "variant-pills";
        vars.forEach((v, vIdx) => {
          const btnV = document.createElement("button");
          btnV.type = "button";
          btnV.className = "variant-pill" + (item.variantIndex === vIdx ? " active" : "");
          const extra = v.potenciaSolar ? ` • ${v.potenciaSolar}W` : (v.capacidadBat ? ` • ${v.capacidadBat}kWh` : (v.maxTorque ? ` • ${v.maxTorque}N·m` : ""));
          btnV.textContent = `${item.variantIndex === vIdx ? "● " : "○ "}${v.label} (${v.masa} kg${extra})`;
          btnV.addEventListener("click", async () => {
            btnV.disabled = true;
            await cambiarVariantePieza(idx, vIdx);
            renderCatalogoModal();
          });
          pillsWrap.appendChild(btnV);
        });
        card.appendChild(pillsWrap);
      }

      const btnSel = document.createElement("button");
      btnSel.type = "button";
      btnSel.className = "cat-select-btn";
      btnSel.textContent = item.montada && !item.desprendida
        ? "✖ Desmontar pieza"
        : "➕ Montar en el auto ahora";
      btnSel.addEventListener("click", () => {
        moverPieza(idx, !(item.montada && !item.desprendida));
        seleccionarPieza(idx, false);
        renderCatalogoModal();
      });
      card.appendChild(btnSel);
      catalogoGrid.appendChild(card);
    });
  }

  function abrirCatalogoModal() {
    if (!modalCatalogo) return;
    renderCatalogoModal();
    modalCatalogo.classList.remove("hidden");
  }

  document.getElementById("btn-abrir-catalogo")?.addEventListener("click", abrirCatalogoModal);
  document.getElementById("btn-abrir-catalogo-panel")?.addEventListener("click", abrirCatalogoModal);
  document.getElementById("btn-cerrar-catalogo")?.addEventListener("click", () => {
    modalCatalogo?.classList.add("hidden");
  });
  modalCatalogo?.addEventListener("click", (e) => {
    if (e.target === modalCatalogo) modalCatalogo.classList.add("hidden");
  });
  document.querySelectorAll("#catalogo-tabs .cat-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      document.querySelectorAll("#catalogo-tabs .cat-tab").forEach((t) => t.classList.remove("active"));
      tab.classList.add("active");
      catalogoFiltroActivo = tab.getAttribute("data-cat") || "variantes";
      renderCatalogoModal();
    });
  });

  // =========================================================================
  // MINIMIZAR / RESTAURAR RECUADROS HUD
  // =========================================================================

  // Filtros y buscador en vivo del Catálogo Lateral (#panel-piezas)
  let sideCatFilter = "todas";
  const sideSearchInput = document.getElementById("catalogo-side-search");
  function filtrarCatalogoLateral() {
    const q = (sideSearchInput?.value || "").trim().toLowerCase();
    piezasEstado.forEach((p) => {
      const grp = p.li.dataset.grupo || "";
      const hasV = p.li.dataset.tieneVars === "1";
      let visible = true;
      if (sideCatFilter === "variantes" && !hasV) visible = false;
      else if (sideCatFilter !== "todas" && sideCatFilter !== "variantes" && grp !== sideCatFilter) visible = false;
      if (visible && q) {
        const txt = (p.cfg.nombre + " " + p.cfg.code + " " + p.cfg.material).toLowerCase();
        if (!txt.includes(q)) visible = false;
      }
      p.li.style.display = visible ? "" : "none";
    });
  }
  document.querySelectorAll("#side-cat-tabs .side-cat-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      document.querySelectorAll("#side-cat-tabs .side-cat-tab").forEach((t) => t.classList.remove("active"));
      tab.classList.add("active");
      sideCatFilter = tab.getAttribute("data-side-cat") || "todas";
      filtrarCatalogoLateral();
    });
  });
  sideSearchInput?.addEventListener("input", filtrarCatalogoLateral);

  function toggleMinimizarPanel(targetId, forceState = null) {
    const el = document.getElementById(targetId);
    if (!el) return;
    const nextMin = forceState !== null ? forceState : !el.classList.contains("minimized");
    el.classList.toggle("minimized", nextMin);
    const btn = document.querySelector(`.panel-min-btn[data-min-target="${targetId}"]`);
    if (btn) btn.textContent = nextMin ? "+" : "−";
  }

  document.querySelectorAll(".panel-min-btn").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const targetId = btn.getAttribute("data-min-target");
      if (targetId) toggleMinimizarPanel(targetId);
    });
  });

  let todosMinimizados = false;
  document.getElementById("btn-min-all")?.addEventListener("click", () => {
    todosMinimizados = !todosMinimizados;
    ["panel-piezas", "ficha-tecnica", "panel-telemetria", "barra-inferior"].forEach((id) => {
      toggleMinimizarPanel(id, todosMinimizados);
    });
    const btnAll = document.getElementById("btn-min-all");
    if (btnAll) btnAll.textContent = todosMinimizados ? "👁️ Mostrar UI" : "👁️ UI";
  });

  engine.runRenderLoop(() => {
    scene.render();
  });
}).catch((err) => {
  console.error("Error fatal iniciando escena 3D:", err);
  updateLoadingProgress(100, "Error al iniciar WebGL / modelos : " + err.message);
});

window.addEventListener("resize", () => {
  engine.resize();
});

