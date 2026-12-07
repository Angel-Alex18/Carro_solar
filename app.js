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
import { t, setLanguage, getLanguage } from "./i18n/index.js";
import { PIEZAS_DATA as PIEZAS_CATALOGO } from "./src/core/catalogo-piezas.js";
import { obtenerContexto, iniciarIntegracion } from "./src/ui/integracion.js";
import { hayDialogoAbierto, escribiendo, abrirDialogo, h } from "./src/ui/dom.js";
import { capturarEstado, configuracionDesdeProgreso, planReconstruccion, POLITICA_RECUPERACION } from "./src/core/estado-carro.js";
import { especificaciones, aplicarAlMotor, efectoPieza, CONCEPTOS_CARROCERIA } from "./src/core/vehiculo.js";
import { crearRng, danoPorChoque, elegirDesprendidas } from "./src/core/danos.js";
import { almacenDispositivo, almacen as almacenUsuarioActual } from "./src/core/almacen-usuario.js";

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

const modelosFallidos = [];
const GARAGE_X = 0.0;
const GARAGE_Z = 0.0;

// =========================================================================
// 24 PIEZAS CAD REALES CON PROPIEDADES FÍSICAS Y AERODINÁMICAS REALES
// =========================================================================
// Catálogo único de piezas en src/core/catalogo-piezas.js (datos puros); aquí se convierten las posiciones a Vector3.
const PIEZAS_DATA = PIEZAS_CATALOGO.map((p) => ({
  ...p,
  posMesa: Vector3.FromArray(p.posMesa),
  offsetExplosion: p.offsetExplosion ? Vector3.FromArray(p.offsetExplosion) : Vector3.Zero()
}));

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
  const tex = new DynamicTexture("texAsfalto", { width: 1024, height: 512 }, scene, false);
  const ctx = tex.getContext();
  ctx.fillStyle = "#1b1e23";
  ctx.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 24000; i++) {
    const x = Math.random() * 1024;
    const y = Math.random() * 512;
    const v = 22 + Math.floor(Math.random() * 28);
    ctx.fillStyle = `rgb(${v},${v},${v + 3})`;
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.fillStyle = "#f8fafc";
  ctx.fillRect(0, 20, 1024, 14);
  ctx.fillRect(0, 478, 1024, 14);
  ctx.fillStyle = "#facc15";
  ctx.fillRect(60, 249, 360, 14);
  ctx.fillRect(580, 249, 360, 14);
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
  updateLoadingProgress(8, "Comprobando la sesión de STEAM...");
  // Identidad y permisos desde el servidor (SUB-03.01–03.05): el rol ya no se activa con un botón.
  const ctx = await obtenerContexto();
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

  const shadowGen = new ShadowGenerator(2048, luzSol);
  shadowGen.useBlurExponentialShadowMap = true;
  shadowGen.blurKernel = 16;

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

  crearMesaIngenieria(scene, "mesa_garaje_norte", 0.0, -6.8, 16.6, 1.7, matAcero, matMadera);
  registrarObstaculoAABB("Mesa Norte (Chasis y Cabina)", 0.0, -6.8, 16.6, 1.7);

  crearMesaIngenieria(scene, "mesa_garaje_sur", 0.0, 6.8, 16.6, 1.7, matAcero, matMadera);
  registrarObstaculoAABB("Mesa Sur (Carrocería y Paneles)", 0.0, 6.8, 16.6, 1.7);

  crearMesaIngenieria(scene, "mesa_garaje_fondo", -8.4, 0.0, 1.7, 10.6, matAcero, matMadera);
  registrarObstaculoAABB("Mesa Fondo (Tren Motriz y Ruedas)", -8.4, 0.0, 1.7, 10.6);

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

  const cruceCebra = MeshBuilder.CreateGround("cruceCebra", { width: 3.4, height: 18.4 }, scene);
  cruceCebra.position.set(17.8, 0.002, 0);
  const matCebra = new PBRMaterial("matCebra", scene);
  matCebra.albedoTexture = crearTexturaCrucePeatonal(scene);
  matCebra.roughness = 0.8;
  cruceCebra.material = matCebra;

  const carretera = MeshBuilder.CreateGround("carretera", { width: 22, height: 520 }, scene);
  carretera.position.set(30.5, -0.01, 0);
  carretera.receiveShadows = true;
  const matAsfalto = new PBRMaterial("matAsfalto", scene);
  matAsfalto.albedoTexture = crearTexturaAsfalto(scene);
  matAsfalto.albedoTexture.uScale = 1;
  matAsfalto.albedoTexture.vScale = 30;
  matAsfalto.albedoTexture.wAng = Math.PI / 2;
  matAsfalto.roughness = 0.82;
  matAsfalto.metallic = 0.05;
  carretera.material = matAsfalto;

  const matBanqueta = new PBRMaterial("matBanqueta", scene);
  matBanqueta.albedoColor = new Color3(0.68, 0.70, 0.72);
  matBanqueta.roughness = 0.85;

  const matCesped = new PBRMaterial("matCesped", scene);
  matCesped.albedoColor = new Color3(0.18, 0.46, 0.20);
  matCesped.roughness = 0.92;

  const banquetaOeste = MeshBuilder.CreateBox("banqO", { width: 3.2, height: 0.12, depth: 520 }, scene);
  banquetaOeste.position.set(18.0, 0.05, 0);
  banquetaOeste.material = matBanqueta;

  const banquetaEste = MeshBuilder.CreateBox("banqE", { width: 3.8, height: 0.12, depth: 520 }, scene);
  banquetaEste.position.set(43.4, 0.05, 0);
  banquetaEste.material = matBanqueta;

  const terreno = MeshBuilder.CreateGround("terreno", { width: 700, height: 700 }, scene);
  terreno.position.set(45, -0.04, 0);
  terreno.material = matCesped;

  const matPoste = new PBRMaterial("matPoste", scene);
  matPoste.albedoColor = new Color3(0.20, 0.23, 0.27);
  matPoste.metallic = 0.82;
  const matCopa1 = new PBRMaterial("matCopa1", scene);
  matCopa1.albedoColor = new Color3(0.13, 0.36, 0.15);
  matCopa1.roughness = 0.88;
  const matCopa2 = new PBRMaterial("matCopa2", scene);
  matCopa2.albedoColor = new Color3(0.22, 0.48, 0.18);
  matCopa2.roughness = 0.85;
  const matTronco = new PBRMaterial("matTronco", scene);
  matTronco.albedoColor = new Color3(0.32, 0.21, 0.13);

  const coloresEdificios = [
    new Color3(0.85, 0.87, 0.90),
    new Color3(0.76, 0.80, 0.85),
    new Color3(0.86, 0.82, 0.75),
    new Color3(0.12, 0.25, 0.42)
  ];
  const matVentana = new PBRMaterial("matVentana", scene);
  matVentana.albedoColor = new Color3(0.12, 0.28, 0.45);
  matVentana.metallic = 0.85;
  matVentana.roughness = 0.12;

  const matVidrioParada = new PBRMaterial("matVidrioParada", scene);
  matVidrioParada.albedoColor = new Color3(0.65, 0.85, 0.98);
  matVidrioParada.alpha = 0.45;
  matVidrioParada.roughness = 0.08;

  const matLampara = new StandardMaterial("matLampara", scene);
  matLampara.emissiveColor = new Color3(1.0, 0.94, 0.72);

  crearParadaBusCampus(scene, 43.2, -22, matUPVAzul, matVidrioParada, matMadera);
  registrarObstaculoAABB("Parada de Autobús UPV", 43.5, -22, 1.5, 4.0);

  crearParadaBusCampus(scene, 43.2, 26, matUPVAzul, matVidrioParada, matMadera);
  registrarObstaculoAABB("Parada de Autobús Sur", 43.5, 26, 1.5, 4.0);

  for (let z = -220; z <= 220; z += 22) {
    const basePosteE = MeshBuilder.CreateCylinder("bposteE_" + z, { height: 0.45, diameter: 0.48 }, scene);
    basePosteE.position.set(42.2, 0.225, z);
    basePosteE.material = matAcero;
    const posteE = MeshBuilder.CreateCylinder("posteE_" + z, { height: 6.5, diameter: 0.22 }, scene);
    posteE.position.set(42.2, 3.25, z);
    posteE.material = matPoste;
    const brazoE = MeshBuilder.CreateBox("brazoE_" + z, { width: 1.5, height: 0.12, depth: 0.14 }, scene);
    brazoE.position.set(41.5, 6.4, z);
    brazoE.material = matPoste;
    const focoE = MeshBuilder.CreateBox("focoE_" + z, { width: 0.6, height: 0.12, depth: 0.30 }, scene);
    focoE.position.set(40.9, 6.32, z);
    focoE.material = matLampara;
    registrarObstaculoAABB("Lámpara de Alumbrado Este", 42.2, z, 0.65, 0.65);

    if (Math.abs(z) > 11.5) {
      const basePosteO = MeshBuilder.CreateCylinder("bposteO_" + z, { height: 0.45, diameter: 0.48 }, scene);
      basePosteO.position.set(18.6, 0.225, z);
      basePosteO.material = matAcero;
      const posteO = MeshBuilder.CreateCylinder("posteO_" + z, { height: 6.5, diameter: 0.22 }, scene);
      posteO.position.set(18.6, 3.25, z);
      posteO.material = matPoste;
      const brazoO = MeshBuilder.CreateBox("brazoO_" + z, { width: 1.5, height: 0.12, depth: 0.14 }, scene);
      brazoO.position.set(19.3, 6.4, z);
      brazoO.material = matPoste;
      const focoO = MeshBuilder.CreateBox("focoO_" + z, { width: 0.6, height: 0.12, depth: 0.30 }, scene);
      focoO.position.set(19.9, 6.32, z);
      focoO.material = matLampara;
      registrarObstaculoAABB("Lámpara de Alumbrado Oeste", 18.6, z, 0.65, 0.65);
    }

    if (z % 44 === 0) {
      crearHidranteDetallado(scene, 42.0, z + 5.5, matRojoHidrante, matCromo);
      registrarObstaculoAABB("Hidrante contra Incendios", 42.0, z + 5.5, 0.6, 0.6);

      crearBuzonPostalDetallado(scene, 42.4, z - 6.0, matUPVAzul, matAcero, matRojoHidrante);
      registrarObstaculoAABB("Buzón Postal UPV", 42.4, z - 6.0, 0.7, 0.8);

      crearSenalTransito(scene, 42.0, z + 10.5, 0, matAcero, matRojoHidrante, matBlanco);
      registrarObstaculoAABB("Señal de Tránsito", 42.0, z + 10.5, 0.5, 0.5);
    } else if (Math.abs(z) > 13) {
      crearHidranteDetallado(scene, 18.8, z + 6.0, matRojoHidrante, matCromo);
      registrarObstaculoAABB("Hidrante Oeste", 18.8, z + 6.0, 0.6, 0.6);

      crearBancaCampus(scene, 43.8, z + 4.5, Math.PI, matMadera, matAcero);
      registrarObstaculoAABB("Banca del Campus", 43.8, z + 4.5, 0.9, 2.0);
    }

    const hash = Math.abs(Math.sin(z * 12.9898) * 43758.5453);
    const escala1 = 0.88 + (hash % 0.62);
    const tipo1 = Math.floor(hash) % 3;
    const treeX1 = 46.0 + (hash % 3.2);
    crearArbolRealista(scene, treeX1, z + 7.5, escala1, tipo1, matTronco, matCopa1, matCopa2);
    registrarObstaculoAABB("Árbol del Campus", treeX1, z + 7.5, 0.9 * escala1, 0.9 * escala1);

    if (Math.abs(z) > 15) {
      const escala2 = 0.85 + ((hash * 3) % 0.58);
      const tipo2 = (tipo1 + 1) % 3;
      const treeX2 = 14.8 - (hash % 2.5);
      crearArbolRealista(scene, treeX2, z + 9.0, escala2, tipo2, matTronco, matCopa1, matCopa2);
      registrarObstaculoAABB("Árbol Oeste", treeX2, z + 9.0, 0.9 * escala2, 0.9 * escala2);
    }

    const idxColor = Math.floor(hash * 7) % coloresEdificios.length;
    const anchoEd = 12 + (Math.floor(hash * 3) % 7);
    const profEd = 14 + (Math.floor(hash * 5) % 6);
    const altoEd = 8 + (Math.floor(hash * 11) % 16);
    const posXEd = 53.5 + (Math.floor(hash * 2) % 4);

    const edif = MeshBuilder.CreateBox("edif_" + z, { width: anchoEd, height: altoEd, depth: profEd }, scene);
    edif.position.set(posXEd, altoEd / 2, z);
    const matEdif = new PBRMaterial("matEdif_" + z, scene);
    matEdif.albedoColor = coloresEdificios[idxColor];
    matEdif.roughness = 0.55;
    edif.material = matEdif;
    registrarObstaculoAABB(`Edificio UPV #${Math.abs(z)}`, posXEd, z, anchoEd, profEd);

    const pretil = MeshBuilder.CreateBox("pretil_" + z, { width: anchoEd + 0.5, height: 0.48, depth: profEd + 0.5 }, scene);
    pretil.position.set(posXEd, altoEd + 0.22, z);
    pretil.material = matUPVAzul;

    const pisos = Math.floor(altoEd / 3.4);
    for (let p = 1; p < pisos; p++) {
      const bandaVidrio = MeshBuilder.CreateBox("vid_" + z + "_" + p, {
        width: anchoEd + 0.14,
        height: 1.25,
        depth: profEd + 0.14
      }, scene);
      bandaVidrio.position.set(posXEd, p * 3.3, z);
      bandaVidrio.material = matVentana;
    }

    if (Math.abs(z) > 18) {
      const anchoEdW = 11;
      const profEdW = 14;
      const altoEdW = 9 + (Math.floor(hash * 5) % 11);
      const posXEdW = 6.5;
      const edifW = MeshBuilder.CreateBox("edifW_" + z, { width: anchoEdW, height: altoEdW, depth: profEdW }, scene);
      edifW.position.set(posXEdW, altoEdW / 2, z);
      edifW.material = matFachadaExt;
      registrarObstaculoAABB(`Módulo Campus Oeste #${Math.abs(z)}`, posXEdW, z, anchoEdW, profEdW);
    }
  }

  for (const endZ of [-245, 245]) {
    const muroFin = MeshBuilder.CreateBox("muroFin_" + endZ, { width: 38, height: 1.6, depth: 1.5 }, scene);
    muroFin.position.set(30.5, 0.8, endZ);
    muroFin.material = matUPVDorado;
    registrarObstaculoAABB("Barrera Final de Avenida", 30.5, endZ, 38, 2.0);
  }
  const muroEsteLim = MeshBuilder.CreateBox("muroLimEste", { width: 1.0, height: 1.2, depth: 500 }, scene);
  muroEsteLim.position.set(45.5, 0.6, 0);
  muroEsteLim.isVisible = false;
  registrarObstaculoAABB("Barda Perimetral Campus Este", 45.5, 0, 1.5, 500);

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
  matHolograma.alpha = 0.25;
  matHolograma.backFaceCulling = false;

  const piezasEstado = [];
  const listaUI = document.getElementById("lista-piezas");
  const carroceriaMats = [];
  let vistaExplosion = false;
  let guiaHolograficaActiva = true;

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
    const rootNodes = [];

    for (let s = 0; s < cfg.archivos.length; s++) {
      const sub = cfg.archivos[s];
      let result;
      try {
        result = await SceneLoader.ImportMeshAsync("", "./modelos/", sub.file, scene);
      } catch (errGlb) {
        // SUB-23.09: si un GLB falla, se usa una caja de sustitución y se informa (antes la carga entera se detenía).
        console.warn(`[GLB] No se pudo cargar ${sub.file}`, errGlb);
        modelosFallidos.push(sub.file);
        const caja = MeshBuilder.CreateBox(`sustituto_${cfg.id}_${s}`, { width: 0.6, height: 0.25, depth: 0.6 }, scene);
        result = { meshes: [caja] };
      }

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
        }
      });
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

    piezaPivot.position.copyFrom(cfg.posMesa);

    const li = document.createElement("li");
    li.className = "pieza-item";
    li.innerHTML = `
      <div class="pieza-left">
        <span class="key-cap">${cfg.code}</span>
        <span>${cfg.nombre}</span>
      </div>
      <span class="estado-dot">En mesa</span>
    `;
    li.addEventListener("click", () => togglePieza(i));
    listaUI.appendChild(li);

    piezasEstado.push({
      cfg,
      pivot: piezaPivot,
      ghost: ghostPivot,
      wheelSteerNode,
      wheelSpinNode,
      meshes: meshesPieza,
      li,
      montada: false,
      desprendida: false,
      velFisica: Vector3.Zero(),
      rotFisica: Vector3.Zero(),
      targetPos: cfg.posMesa.clone()
    });
  }

  updateLoadingProgress(96, "Acoplando motor físico real, STEAM y persistencia...");
  const physics = new SolarVehiclePhysics({
    forwardAxis: "x",
    wheelbase: 2.70,
    trackWidth: 1.56,
    wheelRadius: 0.28,
    baseCd: 0.145,
    baseFrontalArea: 0.42,
    position: new Vector3(GARAGE_X, 0.06, GARAGE_Z)
  });

  let integracion = null;
  let ultimaConduccion = null;
  let sensibilidadGiro = 1;
  let rngDanos = crearRng(2026); // daños reproducibles (SUB-19.08)

  const steam = new SteamManager({
    soloLectura: ctx.soloLectura,
    onStateChange: () => {
      actualizarBarraSTEAM();
      integracion?.notificarCambio(); // autoguardado con espera, nunca por fotograma (SUB-05.05, 05.06)
    },
    onGearRatioChange: (N) => {
      physics.gearRatio = N;
      integracion?.notificarCambio();
    },
    onCarroceriaChange: (concept, cdA, colorHex) => {
      // El concepto cambia Cd·A como factor sobre las piezas; el color solo cambia la apariencia (SUB-19.03).
      steam.progress.A.concept = concept;
      syncPhysicsFromAssembledParts();
      const col = Color3.FromHexString(colorHex);
      carroceriaMats.forEach((m) => { m.albedoColor = col; });
      actualizarBarraSTEAM();
    },
    onBmsChange: (vMax, vMin, regenRatio) => {
      try { physics.setBmsConfig(vMax, vMin, regenRatio); } catch (e) { mostrarToast(`⚠️ ${e.message}`); }
      actualizarBarraSTEAM();
      integracion?.notificarCambio();
    },
    onCuestionario: (leccion, indice) => integracion?.registrarLeccion(leccion, indice),
    onExplicacion: (fase, texto) => integracion?.agregarEntrada({ tipo: "explicacion", fase, texto, temas: [] }),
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

  /** Configuración completa actual (transmisión, solar, ambiente, BMS, carrocería). */
  function configuracionActual() {
    return configuracionDesdeProgreso(steam.progress, { vientoMs: physics.headwindSpeed, pendienteRad: physics.roadSlopeAngle, sombra: 1 });
  }
  /** Aplicación ÚNICA de parámetros al motor físico (SUB-11.07): piezas intactas + configuración. Idempotente. */
  function syncPhysicsFromAssembledParts() {
    const ids = piezasEstado.filter((p) => p.montada && !p.desprendida).map((p) => p.cfg.id);
    const cfg = configuracionActual();
    const sombra = physics.shadowFraction;
    aplicarAlMotor(physics, especificaciones(ids, cfg.carroceria), cfg);
    physics.setEnvironment({ shadowFraction: sombra });
  }

  let piezaHoverIdx = -1;
  let pointerDownPos = null;
  let piezaArrastradaIdx = -1;

  scene.onPointerObservable.add((pointerInfo) => {
    switch (pointerInfo.type) {
      case 4: {
        if (piezaArrastradaIdx !== -1 && pointerInfo.pickInfo && pointerInfo.pickInfo.pickedPoint) {
          const item = piezasEstado[piezaArrastradaIdx];
          if (!item.montada && !item.desprendida) {
            const localPt = Vector3.TransformCoordinates(
              pointerInfo.pickInfo.pickedPoint,
              Matrix.Invert(autoRaiz.getWorldMatrix())
            );
            item.pivot.position.x = localPt.x;
            item.pivot.position.y = Math.max(0.45, localPt.y + 0.25);
            item.pivot.position.z = localPt.z;
            item.targetPos.copyFrom(item.pivot.position);
          }
          return;
        }

        const pick = scene.pick(scene.pointerX, scene.pointerY, (m) => m.isPickable && m.metadata && (m.metadata.piezaIndex !== undefined || m.metadata.esHerramienta));
        const newHover = (pick && pick.hit && pick.pickedMesh.metadata.piezaIndex !== undefined) ? pick.pickedMesh.metadata.piezaIndex : -1;
        if (newHover !== piezaHoverIdx) {
          if (piezaHoverIdx !== -1) {
            piezasEstado[piezaHoverIdx].meshes.forEach((m) => { m.renderOutline = false; });
          }
          piezaHoverIdx = newHover;
          if (piezaHoverIdx !== -1) {
            piezasEstado[piezaHoverIdx].meshes.forEach((m) => {
              m.renderOutline = true;
              m.outlineColor = new Color3(0.22, 0.85, 1.0);
              m.outlineWidth = 0.03;
            });
            canvas.style.cursor = "pointer";
          } else {
            canvas.style.cursor = "grab";
          }
        }
        break;
      }

      case 1: {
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
          if (!piezasEstado[idx].montada && !piezasEstado[idx].desprendida && !steam.isTeacherMode) {
            piezaArrastradaIdx = idx;
            camOrbital.detachControl();
          }
        }
        break;
      }

      case 2: {
        if (piezaArrastradaIdx !== -1) {
          const item = piezasEstado[piezaArrastradaIdx];
          const distCentro = Math.hypot(item.pivot.position.x, item.pivot.position.z);
          const distClick = pointerDownPos ? Math.hypot(scene.pointerX - pointerDownPos.x, scene.pointerY - pointerDownPos.y) : 0;
          if (distClick < 8 || distCentro < 2.8) {
            moverPieza(piezaArrastradaIdx, true);
          } else {
            item.targetPos = item.cfg.posMesa.clone();
          }
          piezaArrastradaIdx = -1;
          if (idxCamara === 0) camOrbital.attachControl(canvas, true);
          pointerDownPos = null;
          return;
        }

        if (pointerDownPos) {
          const distClick = Math.hypot(scene.pointerX - pointerDownPos.x, scene.pointerY - pointerDownPos.y);
          if (distClick < 6) {
            const pick = scene.pick(scene.pointerX, scene.pointerY, (m) => m.isPickable && m.metadata && m.metadata.piezaIndex !== undefined);
            if (pick && pick.hit) {
              togglePieza(pick.pickedMesh.metadata.piezaIndex);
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
    const piezasPerdidas = 24 - piezasIntactas;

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

    let factorVelocidad = 0.35 + 0.65 * (piezasIntactas / 24);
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
    const dano = danoPorChoque(velKmh);
    if (dano <= 0) return;
    integridad = Math.max(0, integridad - dano);

    psExplosion.emitRate = 280;
    setTimeout(() => { if (!explotado) psExplosion.emitRate = 0; }, 180);

    if (integridad <= 0) {
      detonarExplosionVehiculo();
      return;
    }

    const candidatas = piezasEstado.filter((p) => p.montada && !p.desprendida && p.cfg.desprendible);
    let avisoExtra = "";
    for (const elegida of elegirDesprendidas(candidatas, dano, rngDanos)) { // semilla fija: escenario reproducible (SUB-19.08)
      desprenderPiezaPorChoque(elegida, dano / 42.0);
      if (elegida.cfg.ruedaPos) {
        avisoExtra = ` ¡Se salió ${elegida.cfg.nombre} (auto desnivelado)!`;
      }
    }
    integracion?.notificarCambio();

    actualizarUIIntegridad();
    actualizarProgresoYUI(null);
    mostrarToast(`💥 Choque con ${nombreObstaculo} a ${Math.round(velKmh)} km/h (-${dano}%).${avisoExtra}`);
  }

  function repararYReiniciarAuto() {
    if (steam.isTeacherMode && !ctx.soloLectura) return;
    const guardado = registrarConduccion("reparar"); // no se borran silenciosamente los resultados (SUB-13.09)
    rngDanos = crearRng(2026);
    physics.reiniciarContadoresEnergia(); // el balance del recorrido empieza de cero (el anterior ya quedó guardado)
    velocidadMaxSesion = 0; misionCompletadaSesion = false;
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
        p.pivot.position.set(0, 0, 0);
        p.targetPos.set(0, 0, 0);
        p.li.classList.remove("danada");
        p.li.classList.add("montada");
        p.li.querySelector(".estado-dot").textContent = "Montada ✓";
      } else {
        p.pivot.position.copyFrom(p.cfg.posMesa);
        p.targetPos.copyFrom(p.cfg.posMesa);
        p.li.classList.remove("danada", "montada");
        p.li.querySelector(".estado-dot").textContent = "En mesa";
      }
    });

    syncPhysicsFromAssembledParts();
    activarCamara(0);
    camOrbital.target = new Vector3(GARAGE_X, 0.55, GARAGE_Z);
    actualizarUIIntegridad();
    actualizarProgresoYUI(null);
    mostrarToast(`🔧 Auto Solar UPV reparado y nivelado al 100% en el garaje.${guardado ? ` ${guardado}` : ""}`);
  }

  document.getElementById("btn-reparar").addEventListener("click", repararYReiniciarAuto);
  document.getElementById("btn-repair-footer").addEventListener("click", repararYReiniciarAuto);

  function actualizarGuiaHolografica() {
    const idxSiguiente = piezasEstado.findIndex((p) => !p.montada);
    piezasEstado.forEach((p, idx) => {
      const esSiguiente = (idx === idxSiguiente);
      p.li.classList.toggle("siguiente", esSiguiente);
      p.ghost.setEnabled(guiaHolograficaActiva && esSiguiente && !p.montada);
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
      // El estado no depende solo del color (SUB-23.04): símbolo + texto accesible.
      if (!btn.dataset.base) btn.dataset.base = btn.textContent.trim();
      const st = steam.progress[p].completed ? ["✓", "completada"] : steam.progress[p].unlocked ? ["", "disponible"] : ["🔒", "bloqueada"];
      btn.textContent = `${btn.dataset.base}${st[0] ? " " + st[0] : ""}`;
      btn.setAttribute("aria-label", `${btn.dataset.base}: ${st[1]}${steam.currentPhase === p ? ", fase actual" : ""}`);
      if (steam.currentPhase === p) btn.setAttribute("aria-current", "step"); else btn.removeAttribute("aria-current");
    });
  }

  function actualizarProgresoYUI(itemActiva) {
    const montadasCount = piezasEstado.filter((p) => p.montada && !p.desprendida).length;
    document.getElementById("contador-piezas").textContent = `${montadasCount} / 24`;
    document.getElementById("progress-fill").style.width = `${(montadasCount / 24) * 100}%`;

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
      // Qué cambia esta pieza en el vehículo (SUB-12.01, 12.05–12.07).
      const idsIntactas = piezasEstado.filter((p) => p.montada && !p.desprendida).map((p) => p.cfg.id);
      const ef = efectoPieza(itemActiva.cfg.id, idsIntactas, configuracionActual().carroceria);
      if (ef) {
        const efecto = document.createElement("div");
        efecto.className = "ficha-efecto";
        const partes = [`Masa ${ef.deltaMasaKg >= 0 ? "+" : ""}${ef.deltaMasaKg} kg`, `Cd·A ${ef.deltaCdA >= 0 ? "+" : ""}${ef.deltaCdA} m²`];
        if (ef.deltaCapacidadKwh) partes.push(`Energía ${ef.deltaCapacidadKwh > 0 ? "+" : ""}${ef.deltaCapacidadKwh.toFixed(1)} kWh`);
        if (ef.deltaPotenciaSolarW) partes.push(`Solar pico ${ef.deltaPotenciaSolarW > 0 ? "+" : ""}${Math.round(ef.deltaPotenciaSolarW)} W`);
        efecto.textContent = `Al montarla: ${partes.join(" · ")}. ${ef.explicacionAero}`;
        document.getElementById("ficha-datos").appendChild(efecto);
      }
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
        p.targetPos = p.cfg.posMesa.clone();
      } else if (vistaExplosion) {
        p.targetPos = p.cfg.offsetExplosion.clone();
      } else {
        p.targetPos = Vector3.Zero();
      }
    });
  }

  function moverPieza(idx, montar, skipSave = false, por = "alumno", registrarHistorial = true) {
    if (steam.isTeacherMode) {
      mostrarToast("👁️ Vista de solo lectura: no se modifica el trabajo del alumno.");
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

    if (registrarHistorial) { historialTaller.push({ idx, montar: !montar }); rehacerTaller.length = 0; } // deshacer/rehacer (SUB-12.08)
    item.montada = montar;
    item.montadaPor = montar ? por : null;
    item.li.classList.toggle("montada", montar);
    item.li.querySelector(".estado-dot").textContent = montar ? "Montada ✓" : "En mesa";

    syncPhysicsFromAssembledParts();
    recalcularDestinos();

    const montadasCount = piezasEstado.filter((p) => p.montada && !p.desprendida).length;
    if (montadasCount >= piezasEstado.length) {
      steam.unlockNextPhase("E");
    }

    actualizarProgresoYUI(item);
    actualizarUIIntegridad();

    if (!skipSave) {
      integracion?.notificarCambio();
    }

    if (piezasEstado.every((p) => p.montada && !p.desprendida) && !vistaExplosion) {
      mostrarToast("¡Auto armado (24/24)! Portón abierto y carril libre: pulsa [W] para salir al Campus UPV.");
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

  const historialTaller = []; const rehacerTaller = [];
  function deshacerTaller(rehacer = false) {
    const op = (rehacer ? rehacerTaller : historialTaller).pop(); if (!op) return;
    (rehacer ? historialTaller : rehacerTaller).push({ idx: op.idx, montar: !op.montar });
    moverPieza(op.idx, op.montar, false, "alumno", false);
  }

  /** Estado completo del carro para guardar (SUB-04.01–04.10). */
  function obtenerEstado() {
    const al = almacenLista();
    return capturarEstado({ piezas: piezasEstado, progreso: steam.progress, faseActual: steam.currentPhase, cuestionario: steam.quizAnswers, configuracion: configuracionActual(), ultimaConduccion, aprendizaje: al });
  }
  function almacenLista() {
    const out = {};
    for (const k of ["bitacora", "lecciones", "experimentos"]) { try { out[k] = JSON.parse(integracion?.almacen?.getItem(k) ?? "null") ?? undefined; } catch { /* nada */ } }
    return out;
  }

  /**
   * Restaura un estado de forma determinista (SUB-06.02–06.07): piezas por id ascendente, configuración a los controles y al motor,
   * y política de recuperación: SoC de taller, posición en taller, velocidad y entradas a cero.
   */
  function aplicarEstado(estado) {
    const problemas = [];
    for (const paso of planReconstruccion(estado)) {
      const item = piezasEstado.find((p) => p.cfg.id === paso.id);
      if (!item) { problemas.push(`pieza ${paso.id} no encontrada`); continue; }
      item.desprendida = false; item.pivot.parent = autoRaiz; item.pivot.rotation.set(0, 0, 0);
      item.montada = paso.estado !== "mesa";
      item.montadaPor = estado.montaje.piezas.find((x) => x.id === paso.id)?.por ?? null;
      if (paso.estado === "desprendida") {
        item.desprendida = true; item.pivot.parent = null;
        item.pivot.position.copyFrom(item.cfg.posMesa.add(new Vector3(0, -0.6, 2.2)));
      }
      item.li.classList.toggle("montada", item.montada && !item.desprendida);
      item.li.classList.toggle("danada", item.desprendida);
      item.li.querySelector(".estado-dot").textContent = item.desprendida ? "Desprendida ✗" : item.montada ? "Montada ✓" : "En mesa";
    }
    const c = estado.configuracion;
    steam.progress.M.gearRatio = c.transmision.relacion;
    Object.assign(steam.progress.S, { irradiance: c.solar.irradiancia, angleDeg: c.solar.elevacionDeg, cellTemp: c.solar.temperaturaCeldaC });
    Object.assign(steam.progress.T, { vMax: c.bms.vMaxCelda, vMin: c.bms.vMinCelda, regenRatio: c.bms.regen });
    Object.assign(steam.progress.A, { concept: c.carroceria.concepto, color: c.carroceria.color, cdA: CONCEPTOS_CARROCERIA[c.carroceria.concepto]?.cdA ?? 0.119 });
    for (const f of ["M", "S", "E", "T", "A"]) { steam.progress[f].unlocked = estado.aprendizaje.fases[f].desbloqueada; steam.progress[f].completed = estado.aprendizaje.fases[f].completada; }
    steam.currentPhase = estado.aprendizaje.faseActual; steam.quizAnswers = { ...estado.aprendizaje.cuestionario };
    for (const k of ["bitacora", "lecciones", "experimentos"]) integracion?.almacen?.setItem(k, JSON.stringify(estado.aprendizaje[k] ?? []));
    ultimaConduccion = estado.resultados.ultimaConduccion;
    physics.setEnvironment({ headwindSpeed: c.ambiente.vientoMs, roadSlopeAngle: c.ambiente.pendienteRad });
    try { carroceriaMats.forEach((m) => { m.albedoColor = Color3.FromHexString(c.carroceria.color); }); } catch { /* color inválido ya filtrado */ }
    physics.resetVehicle(new Vector3(GARAGE_X, 0.06, GARAGE_Z));
    physics.soc = POLITICA_RECUPERACION.socInicialPct; physics.reiniciarContadoresEnergia();
    autoRaiz.position.set(GARAGE_X, 0.06, GARAGE_Z); autoRaiz.rotation.set(0, 0, 0);
    for (const k of Object.keys(teclas)) teclas[k] = false;
    integridad = 100; explotado = false;
    syncPhysicsFromAssembledParts(); recalcularDestinos(); actualizarBarraSTEAM(); actualizarProgresoYUI(piezasEstado[0]); actualizarUIIntegridad();
    return problemas;
  }

  /** Guarda el resultado de la conducción antes de reiniciar (SUB-13.09): reiniciar la posición no borra resultados. */
  function registrarConduccion(motivo) {
    if (physics.distanceTraveled < 1) return null;
    const e = physics.energia;
    ultimaConduccion = { motivo, distanciaM: Math.round(physics.distanceTraveled), tiempoS: +physics.lapTime.toFixed(1), velocidadMaxKmh: +(velocidadMaxSesion * 3.6).toFixed(1), socFinalPct: +physics.soc.toFixed(1),
      energiaSolarWh: +e.solarWh.toFixed(2), energiaTraccionWh: +e.traccionWh.toFixed(2), energiaRegeneradaWh: +e.regeneradaWh.toFixed(2), porcentajeRecuperado: physics.porcentajeRecuperado === null ? null : +physics.porcentajeRecuperado.toFixed(1),
      misionCompletada: misionCompletadaSesion, integridadPct: integridad, ts: new Date().toISOString() };
    integracion?.telemetria?.fisicaMuestra?.({ speedKmh: velocidadMaxSesion * 3.6, distanceM: ultimaConduccion.distanciaM });
    integracion?.notificarCambio();
    const texto = `📋 Resultado guardado: ${ultimaConduccion.distanciaM} m · ${ultimaConduccion.velocidadMaxKmh} km/h máx`;
    mostrarToast(texto);
    return texto;
  }
  let velocidadMaxSesion = 0; let misionCompletadaSesion = false;

  actualizarUIIntegridad();

  document.getElementById("btn-montar-todo").addEventListener("click", () => {
    if (steam.isTeacherMode) { alert("⚠️ Modo Profesor (Lectura)"); return; }
    vistaExplosion = false;
    // Montaje de DEMOSTRACIÓN: queda marcado como automático y no cuenta como trabajo del alumno (SUB-12.09).
    piezasEstado.forEach((_, idx) => setTimeout(() => moverPieza(idx, true, idx < 23, "automatico"), idx * 55));
  });

  document.getElementById("btn-desmontar-todo").addEventListener("click", () => {
    if (steam.isTeacherMode) { alert("⚠️ Modo Profesor (Lectura)"); return; }
    steam.confirmReset(() => {
      vistaExplosion = false;
      for (let i = piezasEstado.length - 1; i >= 0; i--) {
        setTimeout(() => moverPieza(i, false, i > 0), (23 - i) * 45);
      }
    });
  });

  document.getElementById("btn-explosion").addEventListener("click", alternarVistaExplosion);

  document.getElementById("btn-instalar-sig").addEventListener("click", () => {
    const siguiente = piezasEstado.findIndex((p) => !p.montada);
    if (siguiente !== -1) moverPieza(siguiente, true);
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
    const bd = document.getElementById("btn-despejar"); if (bd) bd.innerText = "🖥️ " + t("buttons.clear_view", "Despejar") + " [V]";
    const bm = document.getElementById("btn-mostrar-ui"); if (bm) bm.innerText = "👁️ " + t("buttons.show_ui", "Mostrar interfaz") + " [V]";
  }

  // Vista despejada: oculta paneles y herramientas (CSS body.ui-despejada) y deja un botón flotante para recuperarlos.
  const btnDespejar = document.getElementById("btn-despejar");
  const btnMostrarUI = document.getElementById("btn-mostrar-ui");
  function alternarUIDespejada(forzar) {
    const despejar = typeof forzar === "boolean" ? forzar : !document.body.classList.contains("ui-despejada");
    document.body.classList.toggle("ui-despejada", despejar);
    if (btnMostrarUI) btnMostrarUI.hidden = !despejar;
    if (btnDespejar) btnDespejar.setAttribute("aria-pressed", String(despejar));
    // El foco no puede quedarse en un botón oculto: se mueve al botón que corresponde.
    if (despejar) btnMostrarUI?.focus({ preventScroll: true }); else btnDespejar?.focus({ preventScroll: true });
    mostrarToast(despejar ? "🖥️ Vista despejada. Pulsa [V] o el botón 👁️ para volver a mostrar las herramientas." : "🖥️ Herramientas visibles de nuevo.");
  }
  btnDespejar?.addEventListener("click", () => alternarUIDespejada(true));
  btnMostrarUI?.addEventListener("click", () => alternarUIDespejada(false));

  document.getElementById("btn-lang-toggle").addEventListener("click", () => {
    const next = getLanguage() === "es" ? "en" : "es";
    setLanguage(next);
    document.getElementById("btn-lang-toggle").innerText = `🌐 ${next.toUpperCase()}`;
    aplicarTraduccionesUI();
  });

  document.getElementById("btn-export-json").addEventListener("click", () => integracion.exportarJsonUI());
  document.getElementById("btn-laboratorio")?.addEventListener("click", () => integracion.abrirLaboratorio());
  document.getElementById("btn-bitacora")?.addEventListener("click", () => integracion.abrirBitacora());
  document.getElementById("btn-entrega")?.addEventListener("click", () => integracion.abrirEntrega());
  document.getElementById("btn-reto")?.addEventListener("click", () => integracion.abrirReto());
  // Calidad gráfica y movimiento reducido (SUB-23.06, 23.08): menos píxeles en equipos modestos.
  const selCalidad = document.getElementById("sel-calidad");
  if (selCalidad) {
    selCalidad.value = almacenDispositivo().getItem("calidad") ?? (matchMedia("(max-width: 900px)").matches ? "1.5" : "1");
    const aplicarCalidad = () => { engine.setHardwareScalingLevel(Number(selCalidad.value) || 1); almacenDispositivo().setItem("calidad", selCalidad.value); };
    selCalidad.addEventListener("change", aplicarCalidad); aplicarCalidad();
  }
  const rngSens = document.getElementById("rng-sensibilidad");
  if (rngSens) {
    rngSens.value = almacenDispositivo().getItem("sensibilidad") ?? "1"; sensibilidadGiro = Number(rngSens.value) || 1;
    rngSens.addEventListener("input", () => { sensibilidadGiro = Number(rngSens.value) || 1; almacenDispositivo().setItem("sensibilidad", rngSens.value); });
  }
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) document.body.classList.add("movimiento-reducido");
  document.getElementById("btn-export-csv").addEventListener("click", () => integracion.exportarCsvUI());
  const inputImportJson = document.getElementById("input-import-json");
  document.getElementById("btn-import-json").addEventListener("click", () => inputImportJson.click());
  inputImportJson.addEventListener("change", (e) => {
    const file = e.target.files && e.target.files[0];
    if (file) integracion.importarArchivo(file); // tamaño, versión, ids y números se validan y se muestra vista previa (área 7)
    e.target.value = "";
  });

  const teclas = {};

  const soltarControles = () => { for (const k of Object.keys(teclas)) teclas[k] = false; physics.setInputs(0, 0, 0, 0); };
  // Al perder el foco o cambiar de pestaña se sueltan acelerador y giro (SUB-13.02).
  window.addEventListener("blur", soltarControles);
  document.addEventListener("visibilitychange", () => { if (document.hidden) soltarControles(); });
  const ATAJOS_QUE_MODIFICAN = new Set(["e", "q", "m", "r", "t", "z", "y"]);

  window.addEventListener("keydown", (e) => {
    // Los atajos no se activan al escribir en formularios ni con un diálogo abierto (SUB-13.03, 13.04).
    if (escribiendo(e.target) || hayDialogoAbierto()) return;
    vehicleAudio.init();
    const tag = document.activeElement ? document.activeElement.tagName : "";
    if ((e.ctrlKey || e.metaKey) && (e.key === "z" || e.key === "y")) { e.preventDefault(); if (!steam.isTeacherMode) deshacerTaller(e.key === "y"); return; }
    if (steam.isTeacherMode && ATAJOS_QUE_MODIFICAN.has(e.key.toLowerCase())) { mostrarToast("👁️ Solo lectura: ese atajo modificaría el trabajo."); return; }
    if (e.key.toLowerCase() === "f") { activarCamara(idxCamara); camOrbital.target.copyFrom(autoAnchorMesh.getAbsolutePosition()); return; } // centrar cámara (SUB-13.06)
    if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code) && tag !== "INPUT") {
      e.preventDefault();
      if (tag === "BUTTON") document.activeElement.blur();
    }
    const k = e.key.toLowerCase();
    teclas[k] = true;
    teclas[e.code] = true;

    if (k === "e") {
      const siguiente = piezasEstado.findIndex((p) => !p.montada);
      if (siguiente !== -1) moverPieza(siguiente, true);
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
    } else if (k === "l") {
      integracion.abrirLaboratorio();
    } else if (k === "c") {
      activarCamara(idxCamara + 1);
    } else if (k === "m") {
      document.getElementById("btn-montar-todo").click();
    } else if (k === "r") {
      document.getElementById("btn-desmontar-todo").click();
    } else if (k === "t") {
      repararYReiniciarAuto();
    } else if (k === "v") {
      alternarUIDespejada();
    }
  });

  window.addEventListener("keyup", (e) => {
    teclas[e.key.toLowerCase()] = false;
    teclas[e.code] = false;
  });

  function detectarColisionConObjetos(nx, nz) {
    const r = 1.22;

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
    const dt = Math.min((now - lastTime) / 1000, 0.25); // avanzar() integra en subpasos y limita pausas largas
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
    if (hayDialogoAbierto()) { physics.setInputs(0, physics.velocity > 0.1 ? 0.3 : 0, 0, 0); } // pausa: sin entradas mientras hay un diálogo (SUB-13.04)
    const intentandoManejar = !hayDialogoAbierto() && (teclas["w"] || teclas["s"] || teclas["a"] || teclas["d"] || teclas["Space"]);

    if (!todasEnsambladas && intentandoManejar) {
      if (now - avisoArmadoCooldown > 1800) {
        avisoArmadoCooldown = now;
        const faltan = piezasEstado.filter((p) => !p.montada).map((p) => p.cfg.code);
        mostrarToast(`Para conducir faltan ${faltan.length} pieza(s): ${faltan.slice(0, 8).join(", ")}${faltan.length > 8 ? "…" : ""}. Condición: las 24 piezas montadas (las desprendidas pueden faltar).`); // SUB-13.10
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
      const emergencia = Boolean(teclas[" "] || teclas["Space"]);
      physics.frenoEmergencia = emergencia; // SUB-13.08: Espacio = solo fricción, máxima; S = freno normal con regeneración
      let brake = emergencia ? 1.0 : 0.0;
      let reverse = 0.0;

      if (teclas["s"] || teclas["arrowdown"]) {
        if (physics.velocity > 0.35) {
          brake = Math.max(brake, 0.7);
        } else {
          reverse = 1.0;
        }
      }

      let steer = 0.0;
      const sensibilidad = sensibilidadGiro; // SUB-13.05
      if (teclas["a"] || teclas["arrowleft"]) steer = -0.36 * mec.factorGiro * sensibilidad;
      if (teclas["d"] || teclas["arrowright"]) steer = 0.36 * mec.factorGiro * sensibilidad;

      if (!hayDialogoAbierto()) physics.setInputs(throttle, brake, steer, reverse);
      const prevX = physics.position.x;
      const prevZ = physics.position.z;
      const telem = physics.avanzar(dt); // subpasos fijos de 1/120 s (SUB-14.03, 14.04)
      velocidadMaxSesion = Math.max(velocidadMaxSesion, Math.abs(physics.velocity));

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

      const prot = document.getElementById("telem-bms");
      if (prot) prot.textContent = { soc_agotado: "BMS: batería agotada → motor sin par", subtension: "BMS: subtensión → se limita la corriente de descarga", sobretension: "BMS: batería llena → sin regeneración, frena la fricción", sin_bateria: "Sin batería instalada" }[telem.bmsProteccion] ?? "BMS: normal"; // SUB-16.08
      const ener = document.getElementById("telem-energia");
      if (ener) ener.textContent = `Solar ${telem.energia.solarWh.toFixed(1)} Wh · Tracción ${telem.energia.traccionWh.toFixed(1)} Wh · Regenerada ${telem.energia.regeneradaWh.toFixed(2)} Wh${telem.porcentajeRecuperado === null ? "" : ` (${telem.porcentajeRecuperado.toFixed(0)} %)`}`; // SUB-15.09, 16.09, 18.07
      if (physics.missionSuccess) {
        physics.missionSuccess = false;
        misionCompletadaSesion = true; registrarConduccion("mision");
        integracion?.telemetria?.educativo?.("fase_completada", { fase: "E", criterio: "recorrido-450m" });
        steam.showMissionModal(true, telem, () => repararYReiniciarAuto(), () => mostrarToast("🏁 Misión cumplida. Sigue conduciendo o pulsa [T] para volver al taller."));
      } else if (physics.missionFailed) {
        physics.missionFailed = false;
        steam.showMissionModal(false, telem, () => repararYReiniciarAuto());
      }
    }
  });

  // Carga del trabajo guardado al final, cuando todos los controles y estados existen.
  integracion = iniciarIntegracion({ ctx, obtenerEstado, aplicarEstado: (e) => aplicarEstado(e), aviso: (m) => mostrarToast(m), motorActual: () => ({ ...physics.telemetry, energia: { ...physics.energia } }) });
  integracion.almacen = almacenUsuarioActual();
  steam.isTeacherMode = Boolean(ctx.soloLectura);
  await integracion.cargarInicial();
  integracion.almacen = almacenUsuarioActual();
  integracion.iniciarGuardado();
  if (location.hash === "#entrega") setTimeout(() => integracion.abrirEntrega(), 300);
  if (modelosFallidos.length) mostrarToast(`⚠️ No se cargaron ${modelosFallidos.length} modelo(s) 3D; se muestran cajas de sustitución: ${modelosFallidos.slice(0, 3).join(", ")}`);
  actualizarProgresoYUI(piezasEstado[0]);
  hideLoadingScreen();
  return scene;
};

createScene().then((scene) => {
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

