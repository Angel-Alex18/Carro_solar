/**
 * Gestor de Persistencia y Exportación / Importación (JSON y CSV)
 * Proyecto Carro Solar STEAM UPV (36 Piezas GLB 3D)
 */

const STORAGE_KEY_ASSEMBLY = "carro_solar_assembly_progress_v4";

export class ProgressManager {
  constructor(options = {}) {
    this.options = options;
    this.lastSaved = null;
    this.toastTimer = null;
  }

  _readPartInfo(p) {
    const src = p.cfg || p;
    return {
      id: src.id,
      code: src.code || String(src.id).padStart(2, "0"),
      nombre: src.nombre || "Pieza",
      montado: !!(p.montada !== undefined ? p.montada : p.montado) && !p.desprendida,
      desprendida: !!p.desprendida,
      fase: src.faseSTEAM || src.fase || "Fase E (Ingeniería)",
      masa: src.masa || 0,
      deltaCd: src.deltaCd || 0,
      deltaAf: src.deltaAf || 0,
      deltaCdA: src.deltaCdA !== undefined ? src.deltaCdA : Number(((src.deltaCd || 0) * 0.88).toFixed(4)),
      potenciaSolar: src.potenciaSolar || 0,
      capacidadBat: src.capacidadBat || 0,
      esRueda: !!(src.ruedaPos || src.esRueda),
      ruedaTipo: src.ruedaPos || src.ruedaTipo || null
    };
  }

  getStateSnapshot(piezasEstado, steam, physics) {
    const piezasSnapshot = piezasEstado.map((p) => this._readPartInfo(p));
    const montadas = piezasSnapshot.filter((p) => p.montado);
    const montadasCount = montadas.length;
    const totalCount = piezasSnapshot.length;
    const porcentaje = totalCount > 0 ? Math.round((montadasCount / totalCount) * 100) : 0;

    const masaTotal = piezasSnapshot
      .filter((p) => p.montado)
      .reduce((acc, p) => acc + (p.masa || 0), 65);

    const potSolarTotal = piezasSnapshot
      .filter((p) => p.montado)
      .reduce((acc, p) => acc + (p.potenciaSolar || 0), 0);

    const batTotal = piezasSnapshot
      .filter((p) => p.montado)
      .reduce((acc, p) => acc + (p.capacidadBat || 0), 0);

    return {
      version: "4.0",
      app: "Simulador Carro Solar STEAM UPV 3D",
      guardadoEn: new Date().toISOString(),
      timestamp: Date.now(),
      armado: {
        totalPiezas: totalCount,
        piezasMontadas: montadasCount,
        porcentajeArmado: porcentaje,
        idsMontadas: montadas.map((p) => p.id),
        piezas: piezasSnapshot
      },
      metricasVehiculo: {
        masaTotalKg: Math.round(masaTotal * 10) / 10,
        potenciaSolarW: potSolarTotal,
        capacidadBateriaKwh: batTotal,
        cdA: physics ? Number(physics.cdA.toFixed(3)) : 0.119
      },
      steam: {
        currentPhase: steam ? steam.currentPhase : "M",
        progress: steam ? steam.progress : null
      }
    };
  }

  saveToStorage(piezasEstado, steam, physics, notify = true) {
    if (typeof localStorage === "undefined") return false;
    try {
      const data = this.getStateSnapshot(piezasEstado, steam, physics);
      localStorage.setItem(STORAGE_KEY_ASSEMBLY, JSON.stringify(data));
      this.lastSaved = Date.now();

      if (steam && typeof steam.saveProgress === "function") {
        steam.saveProgress();
      }

      this.updateAutosaveUI(true);
      if (notify) {
        this.showToast("💾 Progreso guardado automáticamente");
      }
      return true;
    } catch (e) {
      console.warn("[ProgressManager] Error guardando en localStorage:", e);
      return false;
    }
  }

  loadFromStorage() {
    if (typeof localStorage === "undefined") return null;
    try {
      const raw = localStorage.getItem(STORAGE_KEY_ASSEMBLY);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch (e) {
      console.warn("[ProgressManager] Error leyendo de localStorage:", e);
      return null;
    }
  }

  applyState(state, piezasEstado, steam, physics, carChassisRoot) {
    if (!state || !state.armado) return false;

    const idsMontadas = new Set(
      state.armado.idsMontadas ||
      (state.armado.piezas ? state.armado.piezas.filter((p) => p.montado).map((p) => p.id) : [])
    );

    if (physics && typeof physics.clearAssembledAeroParts === "function") {
      physics.clearAssembledAeroParts();
    }

    piezasEstado.forEach((item) => {
      const info = this._readPartInfo(item);
      const debeEstarMontada = idsMontadas.has(info.id);

      item.desprendida = false;
      if (item.montada !== undefined) {
        item.montada = debeEstarMontada;
      } else {
        item.montado = debeEstarMontada;
      }

      if (debeEstarMontada) {
        if (physics && typeof physics.updateAssembledAeroPart === "function") {
          physics.updateAssembledAeroPart(
            info.id,
            item.cfg ? item.cfg.deltaCd || 0 : item.deltaCdA || 0,
            item.cfg ? item.cfg.deltaAf || 0 : 0
          );
        }
        if (item.pivot && item.cfg) {
          item.pivot.parent = carChassisRoot;
          item.pivot.position.set(0, 0, 0);
          item.pivot.rotation.set(0, 0, 0);
          if (item.targetPos) item.targetPos.set(0, 0, 0);
        } else if (item.nodo) {
          item.nodo.parent = carChassisRoot;
          item.nodo.position.copyFrom(item.posRelativaAlCarro);
          item.nodo.rotation.set(0, 0, 0);
        }
        if (item.li) {
          item.li.classList.remove("danada");
          item.li.classList.add("montada");
          const dot = item.li.querySelector(".estado-dot");
          if (dot) dot.textContent = "Montada ✓";
        }
      } else {
        if (item.pivot && item.cfg) {
          item.pivot.parent = carChassisRoot;
          item.pivot.position.copyFrom(item.cfg.posMesa);
          item.pivot.rotation.set(0, 0, 0);
          if (item.targetPos) item.targetPos.copyFrom(item.cfg.posMesa);
        } else if (item.nodo) {
          item.nodo.parent = null;
          item.nodo.position.copyFrom(item.posAlmacen);
          item.nodo.rotation.set(0, 0, 0);
        }
        if (item.li) {
          item.li.classList.remove("danada", "montada");
          const dot = item.li.querySelector(".estado-dot");
          if (dot) dot.textContent = "En mesa";
        }
      }
    });

    if (steam && state.steam) {
      if (state.steam.progress) {
        steam.progress = { ...steam.progress, ...state.steam.progress };
      }
      if (state.steam.currentPhase) {
        steam.currentPhase = state.steam.currentPhase;
      }
    }

    const montadasCount = piezasEstado.filter((c) => (c.montada !== undefined ? c.montada : c.montado) && !c.desprendida).length;
    if (steam && piezasEstado.length > 0 && montadasCount >= piezasEstado.length) {
      if (steam.progress && steam.progress.E) {
        steam.progress.E.completed = true;
        if (steam.progress.T) steam.progress.T.unlocked = true;
      }
    }

    this.updateAutosaveUI(true);
    return true;
  }

  exportJson(piezasEstado, steam, physics) {
    const data = this.getStateSnapshot(piezasEstado, steam, physics);
    const jsonStr = JSON.stringify(data, null, 2);
    const blob = new Blob([jsonStr], { type: "application/json;charset=utf-8" });
    const fecha = new Date().toISOString().slice(0, 10);
    this.triggerDownload(blob, `carro_solar_progreso_${fecha}.json`);
    this.showToast("📄 Archivo JSON exportado correctamente");
  }

  exportCsv(piezasEstado, steam, physics) {
    const data = this.getStateSnapshot(piezasEstado, steam, physics);
    const sep = ";";
    const lines = [];

    lines.push([
      "Codigo", "ID_Pieza", "Nombre", "Estado", "Fase_STEAM",
      "Masa_kg", "Potencia_Solar_W", "Capacidad_Bat_kWh", "Delta_Cd",
      "Delta_Af_m2", "Es_Rueda", "Pos_Rueda"
    ].join(sep));

    data.armado.piezas.forEach((p) => {
      const fila = [
        `"${p.code}"`, `"${p.id}"`, `"${p.nombre}"`,
        `"${p.montado ? "Montado" : p.desprendida ? "Dañado/Suelto" : "En Mesa"}"`,
        `"${p.fase}"`, p.masa, p.potenciaSolar, p.capacidadBat,
        p.deltaCd, p.deltaAf, p.esRueda ? "Sí" : "No", `"${p.ruedaTipo || "N/A"}"`
      ];
      lines.push(fila.join(sep));
    });

    lines.push("");
    lines.push(["--- RESUMEN TECNICO DEL MONOPLAZA ---", "", "", "", "", "", "", "", "", "", "", ""].join(sep));
    lines.push(["Total de Piezas del Vehiculo", data.armado.totalPiezas].join(sep));
    lines.push(["Piezas Ensambladas", data.armado.piezasMontadas].join(sep));
    lines.push(["Porcentaje de Ensamblaje", `${data.armado.porcentajeArmado}%`].join(sep));
    lines.push(["Masa Total Estimada (kg)", data.metricasVehiculo.masaTotalKg].join(sep));
    lines.push(["Potencia Solar Pico (W)", data.metricasVehiculo.potenciaSolarW].join(sep));
    lines.push(["Capacidad de Bateria (kWh)", data.metricasVehiculo.capacidadBateriaKwh].join(sep));
    lines.push(["Coeficiente Aerodinamico (Cd*A m2)", data.metricasVehiculo.cdA].join(sep));
    lines.push(["Fase STEAM Actual", data.steam ? `Fase ${data.steam.currentPhase}` : "N/A"].join(sep));
    lines.push(["Fecha de Guardado", `"${new Date().toLocaleString()}"`].join(sep));

    const csvContent = "\uFEFF" + lines.join("\r\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const fecha = new Date().toISOString().slice(0, 10);
    this.triggerDownload(blob, `carro_solar_progreso_${fecha}.csv`);
    this.showToast("📊 Archivo CSV exportado correctamente");
  }

  importFromJsonFile(file, onLoaded, onError) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const parsed = JSON.parse(e.target.result);
        if (!parsed || (!parsed.armado && !parsed.idsMontadas && !Array.isArray(parsed))) {
          throw new Error("El archivo no tiene el formato válido de progreso de Carro Solar.");
        }
        if (typeof onLoaded === "function") onLoaded(parsed);
        this.showToast("✅ Progreso importado exitosamente desde JSON");
      } catch (err) {
        console.error("[ProgressManager] Error al importar JSON:", err);
        if (typeof onError === "function") onError(err);
        else alert("Error al leer el archivo JSON: " + err.message);
      }
    };
    reader.onerror = () => alert("Error de lectura del archivo local.");
    reader.readAsText(file, "UTF-8");
  }

  triggerDownload(blob, filename) {
    if (typeof document === "undefined") return;
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    setTimeout(() => {
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    }, 200);
  }

  updateAutosaveUI(isSaved = true) {
    if (typeof document === "undefined") return;
    const textEl = document.getElementById("autosave-text");
    const dotEl = document.querySelector(".autosave-dot");
    if (textEl && dotEl) {
      if (isSaved) {
        textEl.innerText = "Guardado ✓";
        dotEl.classList.add("saved");
        dotEl.classList.remove("saving");
      } else {
        textEl.innerText = "Guardando...";
        dotEl.classList.remove("saved");
        dotEl.classList.add("saving");
      }
    }
  }

  showToast(message) {
    if (typeof document === "undefined") return;
    let toast = document.getElementById("progress-toast");
    if (!toast) {
      toast = document.createElement("div");
      toast.id = "progress-toast";
      toast.style.cssText = `
        position: fixed;
        bottom: 78px;
        left: 50%;
        transform: translateX(-50%) translateY(20px);
        background: rgba(10, 20, 35, 0.94);
        border: 1px solid rgba(80, 200, 120, 0.6);
        color: #ffffff;
        padding: 9px 20px;
        border-radius: 25px;
        font-size: 12.5px;
        font-weight: 600;
        letter-spacing: 0.3px;
        backdrop-filter: blur(12px);
        box-shadow: 0 10px 30px rgba(0, 0, 0, 0.6);
        z-index: 10000;
        pointer-events: none;
        opacity: 0;
        transition: all 0.25s cubic-bezier(0.16, 1, 0.3, 1);
      `;
      document.body.appendChild(toast);
    }

    toast.innerText = message;
    toast.style.opacity = "1";
    toast.style.transform = "translateX(-50%) translateY(0)";

    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      toast.style.opacity = "0";
      toast.style.transform = "translateX(-50%) translateY(20px)";
    }, 2400);
  }
}
