// Catálogo ÚNICO de las 24 piezas del carro solar (SUB-11.04, 11.05, 04.03).
// Datos puros (sin Babylon): app.js convierte posMesa/offsetExplosion a Vector3. Los identificadores `id` son ESTABLES:
// el estado guardado los referencia y nunca deben renumerarse (SUB-04.03).
// Unidades: masa en kg · deltaCd adimensional · deltaAf en m² · potenciaSolar en W pico · capacidadBat en kWh.
export const PIEZAS_DATA = Object.freeze([
  {
    id: 1, fase: "Fase 1: Esqueleto, Cabina y Dirección", faseSTEAM: "Fase E (Ingeniería)", code: "01", desprendible: false,
    archivos: [{ file: "01_bastidor_inferior.glb", color: "#475569", metallic: 0.85, roughness: 0.28 }],
    nombre: "Bastidor Inferior y Piso Nervado",
    categoria: "01/24 • ESQUELETO ESTRUCTURAL",
    descripcion: "Chasis base perimetral con piso plano nervado de aluminio aeronáutico.",
    material: "Aleación Aluminio 6061-T6",
    masa: 26, deltaCd: 0.015, deltaAf: 0.08, potenciaSolar: 0, capacidadBat: 0,
    posMesa: [-7.2, 0.92, -6.8],
    offsetExplosion: [0, 0.0, 0]
  },
  {
    id: 2, faseSTEAM: "Fase E (Ingeniería)", code: "02", desprendible: false,
    archivos: [{ file: "02_jaula_antivuelco.glb", color: "#64748b", metallic: 0.88, roughness: 0.24 }],
    nombre: "Jaula Antivuelco y Arco de Seguridad",
    categoria: "02/24 • SEGURIDAD ESTRUCTURAL",
    descripcion: "Estructura tubular triangulada superior con arco de protección trasero.",
    material: "Acero Cromo-Molibdeno 4130",
    masa: 14, deltaCd: 0.008, deltaAf: 0.02, potenciaSolar: 0, capacidadBat: 0,
    posMesa: [-5.1, 0.92, -6.8],
    offsetExplosion: [0, 0.45, 0]
  },
  {
    id: 3, faseSTEAM: "Fase E (Ingeniería)", code: "03", desprendible: false,
    archivos: [{ file: "03_mamparos_estructurales.glb", color: "#334155", metallic: 0.80, roughness: 0.32 }],
    nombre: "Mamparos de Rigidez Torsional",
    categoria: "03/24 • REFUERZOS DE CHASIS",
    descripcion: "Mamparos transversales donde anclan las horquillas de suspensión y baterías.",
    material: "Aluminio Mecanizado CNC",
    masa: 8, deltaCd: 0.0, deltaAf: 0.0, potenciaSolar: 0, capacidadBat: 0,
    posMesa: [-3.0, 0.92, -6.8],
    offsetExplosion: [0, 0.28, 0]
  },
  {
    id: 4, faseSTEAM: "Fase E (Ingeniería)", code: "04", desprendible: false, useCarbonTex: true,
    archivos: [{ file: "04_banera_habitaculo.glb", color: "#1e293b", metallic: 0.35, roughness: 0.42 }],
    nombre: "Bañera de Habitáculo Sellada",
    categoria: "04/24 • CÁPSULA DE PILOTO",
    descripcion: "Monocasco cerrado de cabina que aísla al piloto de componentes mecánicos.",
    material: "Fibra de Carbono Estructural 3K",
    masa: 10, deltaCd: -0.005, deltaAf: 0.02, potenciaSolar: 0, capacidadBat: 0,
    posMesa: [-0.9, 0.92, -6.8],
    offsetExplosion: [0, 0.52, 0]
  },
  {
    id: 5, faseSTEAM: "Fase E (Ingeniería)", code: "05", desprendible: false, useCarbonTex: true,
    archivos: [{ file: "05_asiento_cubo_carbono.glb", color: "#111827", metallic: 0.25, roughness: 0.55 }],
    nombre: "Asiento Cubo Ergonómico",
    categoria: "05/24 • ERGONOMÍA DE PILOTO",
    descripcion: "Asiento anatómico tipo competición con soportes laterales y reposacabezas.",
    material: "Carbono 3K y Espuma Ignífuga",
    masa: 6, deltaCd: 0.0, deltaAf: 0.0, potenciaSolar: 0, capacidadBat: 0,
    posMesa: [1.2, 0.92, -6.8],
    offsetExplosion: [0.05, 0.72, 0]
  },
  {
    id: 6, faseSTEAM: "Fase E (Ingeniería)", code: "06", desprendible: false,
    archivos: [{ file: "06_columna_cremallera_direccion.glb", color: "#94a3b8", metallic: 0.90, roughness: 0.22 }],
    nombre: "Columna y Cremallera de Dirección",
    categoria: "06/24 • SISTEMA DE DIRECCIÓN",
    descripcion: "Eje articulado de dirección, piñón-cremallera y bieletas hacia las manguetas.",
    material: "Acero Forjado Mecanizado",
    masa: 5, deltaCd: 0.002, deltaAf: 0.0, potenciaSolar: 0, capacidadBat: 0,
    posMesa: [3.1, 0.92, -6.8],
    offsetExplosion: [0.35, 0.62, 0]
  },
  {
    id: 7, faseSTEAM: "Fase E (Ingeniería)", code: "07", desprendible: false,
    archivos: [{ file: "07_volante_f1_telemetria.glb", color: "#dc2626", metallic: 0.65, roughness: 0.28 }],
    nombre: "Volante F1 con Pantalla Telemetría",
    categoria: "07/24 • MANDO DE DIRECCIÓN",
    descripcion: "Volante desmontable de liberación rápida con display digital de velocidad y carga.",
    material: "Fibra de Carbono y Alcántara",
    masa: 2, deltaCd: 0.0, deltaAf: 0.0, potenciaSolar: 0, capacidadBat: 0,
    posMesa: [4.9, 0.92, -6.8],
    offsetExplosion: [0.18, 0.88, 0]
  },
  {
    id: 8, faseSTEAM: "Fase E (Ingeniería)", code: "08", desprendible: false,
    archivos: [{ file: "08_tablero_y_pedales.glb", color: "#334155", metallic: 0.75, roughness: 0.35 }],
    nombre: "Tablero de Instrumentos y Pedales",
    categoria: "08/24 • PEDALERA Y CONSOLA",
    descripcion: "Conjunto pedalera CNC (acelerador y freno regenerativo/hidráulico) y panel.",
    material: "Aluminio Anodizado + Fibra",
    masa: 3.5, deltaCd: 0.0, deltaAf: 0.0, potenciaSolar: 0, capacidadBat: 0,
    posMesa: [6.8, 0.92, -6.8],
    offsetExplosion: [0.42, 0.45, 0]
  },
  {
    id: 9, fase: "Fase 2: Tren Motriz y Rodamiento", faseSTEAM: "Fase E (Ingeniería)", code: "09", desprendible: true,
    archivos: [{ file: "09_suspension_delantera.glb", color: "#dc2626", metallic: 0.78, roughness: 0.26 }],
    nombre: "Suspensión Delantera Doble Horquilla",
    categoria: "09/24 • TREN DELANTERO",
    descripcion: "Brazos independientes tipo A-arm, manguetas y amortiguadores coilover delanteros.",
    material: "Acero Templado y Resortes",
    masa: 10, deltaCd: 0.008, deltaAf: 0.02, potenciaSolar: 0, capacidadBat: 0,
    posMesa: [-8.4, 0.92, -4.4],
    offsetExplosion: [0.65, 0.15, 0]
  },
  {
    id: 10, faseSTEAM: "Fase E (Ingeniería)", code: "10", desprendible: true,
    archivos: [{ file: "10_suspension_trasera.glb", color: "#b91c1c", metallic: 0.78, roughness: 0.26 }],
    nombre: "Suspensión Trasera Independiente",
    categoria: "10/24 • TREN TRASERO",
    descripcion: "Brazos oscilantes traseros con geometría anti-squat ocultos bajo el fuselaje.",
    material: "Acero Templado y Amortiguadores",
    masa: 10, deltaCd: 0.008, deltaAf: 0.02, potenciaSolar: 0, capacidadBat: 0,
    posMesa: [-8.4, 0.92, -3.2],
    offsetExplosion: [-0.65, 0.15, 0]
  },
  {
    id: 11, faseSTEAM: "Fase T (Tecnología)", code: "11", desprendible: false,
    archivos: [{ file: "11_motor_brushless.glb", color: "#d97706", metallic: 0.88, roughness: 0.22 }],
    nombre: "Motor Brushless BLDC 4.0 kW",
    categoria: "11/24 • PROPULSIÓN ELÉCTRICA",
    descripcion: "Motor eléctrico síncrono sin escobillas (82 N·m) alojado en la bahía trasera.",
    material: "Núcleo de Cobre y Aluminio",
    masa: 16, deltaCd: 0.004, deltaAf: 0.0, potenciaSolar: 0, capacidadBat: 0,
    posMesa: [-8.4, 0.92, -2.0],
    offsetExplosion: [-0.35, 0.55, 0]
  },
  {
    id: 12, faseSTEAM: "Fase T (Tecnología)", code: "12", desprendible: false,
    archivos: [{ file: "12_baterias_lifepo4.glb", color: "#eab308", metallic: 0.75, roughness: 0.28 }],
    nombre: "Banco de Baterías LiFePO4 (5.2 kWh)",
    categoria: "12/24 • ALMACENAMIENTO DE ENERGÍA",
    descripcion: "Pack modular LiFePO4 (96V nominal) de alta densidad energética y BMS integrado.",
    material: "Celdas LiFePO4",
    masa: 42, deltaCd: 0.0, deltaAf: 0.0, potenciaSolar: 0, capacidadBat: 5.2,
    posMesa: [-8.4, 0.92, -0.8],
    offsetExplosion: [-0.15, 0.65, 0]
  },
  {
    id: 13, faseSTEAM: "Fase S (Ciencia)", code: "13", desprendible: false,
    archivos: [{ file: "13_controlador_mppt.glb", color: "#0284c7", metallic: 0.82, roughness: 0.24 }],
    nombre: "Controlador Solar MPPT con Disipador",
    categoria: "13/24 • GESTIÓN FOTOVOLTAICA",
    descripcion: "Seguidor del punto de máxima potencia solar (97% efic.) con refrigeración pasiva.",
    material: "Electrónica de Potencia + Aluminio",
    masa: 4.5, deltaCd: 0.002, deltaAf: 0.0, potenciaSolar: 0, capacidadBat: 0,
    posMesa: [-8.4, 0.92, 0.4],
    offsetExplosion: [0.35, 0.65, 0]
  },
  {
    id: 14, faseSTEAM: "Fase E (Ingeniería)", code: "14", desprendible: true, ruedaPos: "FL",
    archivos: [
      { file: "14_rueda_del_izq_caucho.glb", color: "#141619", metallic: 0.08, roughness: 0.78 },
      { file: "14_rueda_del_izq_rin.glb",    color: "#d4af37", metallic: 0.92, roughness: 0.20 }
    ],
    nombre: "Rueda Delantera Izquierda",
    categoria: "14/24 • RODAMIENTO DELANTERO IZQ.",
    descripcion: "Neumático slick de baja rodadura con rin dorado UPV de 7 radios.",
    material: "Caucho + Rin Aleación Dorada",
    masa: 7, deltaCd: 0.012, deltaAf: 0.04, potenciaSolar: 0, capacidadBat: 0,
    posMesa: [-8.4, 0.92, 1.5],
    offsetExplosion: [0.3, 0, 0.85]
  },
  {
    id: 15, faseSTEAM: "Fase E (Ingeniería)", code: "15", desprendible: true, ruedaPos: "FR",
    archivos: [
      { file: "15_rueda_del_der_caucho.glb", color: "#141619", metallic: 0.08, roughness: 0.78 },
      { file: "15_rueda_del_der_rin.glb",    color: "#d4af37", metallic: 0.92, roughness: 0.20 }
    ],
    nombre: "Rueda Delantera Derecha",
    categoria: "15/24 • RODAMIENTO DELANTERO DER.",
    descripcion: "Conjunto rueda-freno delantero derecho equilibrado dinámicamente.",
    material: "Caucho + Rin Aleación Dorada",
    masa: 7, deltaCd: 0.012, deltaAf: 0.04, potenciaSolar: 0, capacidadBat: 0,
    posMesa: [-8.4, 0.92, 2.5],
    offsetExplosion: [0.3, 0, -0.85]
  },
  {
    id: 16, faseSTEAM: "Fase E (Ingeniería)", code: "16", desprendible: true, ruedaPos: "RL",
    archivos: [
      { file: "16_rueda_tras_izq_caucho.glb", color: "#141619", metallic: 0.08, roughness: 0.78 },
      { file: "16_rueda_tras_izq_rin.glb",    color: "#d4af37", metallic: 0.92, roughness: 0.20 }
    ],
    nombre: "Rueda Trasera Izquierda (Tracción)",
    categoria: "16/24 • RODAMIENTO TRASERO IZQ.",
    descripcion: "Rueda motriz trasera izquierda con freno regenerativo.",
    material: "Caucho + Rin Aleación Dorada",
    masa: 8, deltaCd: 0.012, deltaAf: 0.04, potenciaSolar: 0, capacidadBat: 0,
    posMesa: [-8.4, 0.92, 3.5],
    offsetExplosion: [-0.3, 0, 0.85]
  },
  {
    id: 17, faseSTEAM: "Fase E (Ingeniería)", code: "17", desprendible: true, ruedaPos: "RR",
    archivos: [
      { file: "17_rueda_tras_der_caucho.glb", color: "#141619", metallic: 0.08, roughness: 0.78 },
      { file: "17_rueda_tras_der_rin.glb",    color: "#d4af37", metallic: 0.92, roughness: 0.20 }
    ],
    nombre: "Rueda Trasera Derecha (Tracción)",
    categoria: "17/24 • RODAMIENTO TRASERO DER.",
    descripcion: "Rueda motriz trasera derecha con disco ventilado.",
    material: "Caucho + Rin Aleación Dorada",
    masa: 8, deltaCd: 0.012, deltaAf: 0.04, potenciaSolar: 0, capacidadBat: 0,
    posMesa: [-8.4, 0.92, 4.5],
    offsetExplosion: [-0.3, 0, -0.85]
  },
  {
    id: 18, fase: "Fase 3: Carrocería, Solar y Exteriores", faseSTEAM: "Fase A (Arte)", code: "18", desprendible: false, paintableBody: true,
    archivos: [{ file: "18_carroceria_catamaran.glb", color: "#0b4f8a", metallic: 0.72, roughness: 0.16 }],
    nombre: "Carrocería Monocasco Catamarán",
    categoria: "18/24 • FUSELAJE AERODINÁMICO",
    descripcion: "Fuselaje azul institucional UPV con apertura de habitáculo y laca Clear Coat.",
    material: "Fibra de Carbono Prepreg Pintada",
    masa: 18, deltaCd: -0.045, deltaAf: 0.12, potenciaSolar: 0, capacidadBat: 0,
    posMesa: [-6.8, 0.92, 6.8],
    offsetExplosion: [0, 1.25, 0]
  },
  {
    id: 19, faseSTEAM: "Fase A (Arte)", code: "19", desprendible: true,
    archivos: [{ file: "19_cupula_cabina_canopy.glb", color: "#bae6fd", metallic: 0.10, roughness: 0.04, alpha: 0.34 }],
    nombre: "Cúpula Transparente (Canopy)",
    categoria: "19/24 • VISIBILIDAD Y FLUJO LAMINAR",
    descripcion: "Burbuja óptica cristalina ajustada al marco del habitáculo.",
    material: "Policarbonato Óptico UV",
    masa: 4.5, deltaCd: -0.025, deltaAf: 0.02, potenciaSolar: 0, capacidadBat: 0,
    posMesa: [-4.2, 0.92, 6.8],
    offsetExplosion: [0.25, 1.85, 0]
  },
  {
    id: 20, faseSTEAM: "Fase S (Ciencia)", code: "20", desprendible: true, useSolarTex: true,
    archivos: [
      { file: "20_paneles_solares_silicio.glb", color: "#0a192f", metallic: 0.65, roughness: 0.12 },
      { file: "20_paneles_solares_busbars.glb", color: "#e2e8f0", metallic: 0.95, roughness: 0.15 }
    ],
    nombre: "Paneles Solares Curvos Monocristalinos",
    categoria: "20/24 • CAPTACIÓN FOTOVOLTAICA (4 m²)",
    descripcion: "Celdas monocristalinas (23.8% efic.) adaptadas a la curvatura del fuselaje.",
    material: "Silicio Monocristalino Curvo",
    masa: 11, deltaCd: -0.008, deltaAf: 0.01, potenciaSolar: 950, capacidadBat: 0,
    posMesa: [-1.8, 0.92, 6.8],
    offsetExplosion: [-0.15, 1.70, 0]
  },
  {
    id: 21, faseSTEAM: "Fase A (Arte)", code: "21", desprendible: true, useCarbonTex: true,
    archivos: [{ file: "21_aleron_trasero_naca.glb", color: "#1e293b", metallic: 0.55, roughness: 0.25 }],
    nombre: "Alerón Trasero Perfil NACA",
    categoria: "21/24 • CARGA AERODINÁMICA",
    descripcion: "Ala trasera con soportes cuello de cisne para máxima estabilidad a alta velocidad.",
    material: "Compuesto de Carbono 3K",
    masa: 3.5, deltaCd: 0.022, deltaAf: 0.03, potenciaSolar: 0, capacidadBat: 0,
    posMesa: [0.5, 0.92, 6.8],
    offsetExplosion: [-0.85, 1.45, 0]
  },
  {
    id: 22, faseSTEAM: "Fase A (Arte)", code: "22", desprendible: true, useCarbonTex: true,
    archivos: [{ file: "22_difusor_venturi.glb", color: "#1e293b", metallic: 0.55, roughness: 0.28 }],
    nombre: "Difusor Venturi Inferior",
    categoria: "22/24 • EFECTO SUELO",
    descripcion: "Canalizadores aerodinámicos traseros que aceleran el flujo bajo el piso plano.",
    material: "Fibra de Carbono 3K",
    masa: 3, deltaCd: -0.008, deltaAf: 0.01, potenciaSolar: 0, capacidadBat: 0,
    posMesa: [2.6, 0.92, 6.8],
    offsetExplosion: [-0.75, 0.35, 0]
  },
  {
    id: 23, faseSTEAM: "Fase A (Arte)", code: "23", desprendible: true, paintableBody: true,
    archivos: [{ file: "23_carenados_ruedas.glb", color: "#0d5c9e", metallic: 0.70, roughness: 0.18 }],
    nombre: "Carenados Aerodinámicos de Ruedas",
    categoria: "23/24 • REDUCCIÓN DE ARRASTRE",
    descripcion: "4 guardabarros perfilados que reducen drásticamente el arrastre de los neumáticos.",
    material: "Compuesto Ligero Pintado",
    masa: 5, deltaCd: -0.032, deltaAf: -0.06, potenciaSolar: 0, capacidadBat: 0,
    posMesa: [4.7, 0.92, 6.8],
    offsetExplosion: [0.25, 0.85, 0]
  },
  {
    id: 24, faseSTEAM: "Fase E (Ingeniería)", code: "24", desprendible: true,
    archivos: [{ file: "24_espejos_faros_pitot.glb", color: "#f8fafc", metallic: 0.85, roughness: 0.16 }],
    nombre: "Espejos Bala, Faros LED y Tubo Pitot",
    categoria: "24/24 • ÓPTICA Y SENSORES",
    descripcion: "Retrovisores aerodinámicos, proyectores LED y tubo Pitot frontal de velocidad.",
    material: "Aluminio Anodizado + LED",
    masa: 2, deltaCd: 0.006, deltaAf: 0.01, potenciaSolar: 0, capacidadBat: 0,
    posMesa: [6.8, 0.92, 6.8],
    offsetExplosion: [0.55, 0.95, 0]
  }
]);

export const IDS_PIEZAS = Object.freeze(PIEZAS_DATA.map((p) => p.id));
export const piezaPorId = (id) => PIEZAS_DATA.find((p) => p.id === Number(id)) ?? null;
/** Masa del vehículo sin piezas (piloto + base) usada por el resumen técnico. */
export const MASA_BASE_KG = 65;
