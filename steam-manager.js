import { t } from "./i18n/index.js";
import leccionesData from "./lecciones.json";
import objectivesData from "./objectives.json";
import rubricsData from "./rubrics.json";
import { explicacionSuficiente, retroalimentacion } from "./src/core/pedagogia.js";

// La clave heredada "carro_solar_steam_progress_v3" solo se lee para migrar (src/core/almacen-usuario.js).

export class SteamManager {
  constructor(options = {}) {
    this.onStateChange = options.onStateChange || (() => {});
    this.onCarroceriaChange = options.onCarroceriaChange || (() => {});
    this.onBmsChange = options.onBmsChange || (() => {});
    this.onSolarChange = options.onSolarChange || (() => {});
    this.onGearRatioChange = options.onGearRatioChange || (() => {});
    this.onExplicacion = options.onExplicacion || (() => {});
    this.onCuestionario = options.onCuestionario || (() => {});

    this.progress = {
      M: { unlocked: true, completed: false, gearRatio: 4.2, wheelTorque: 290 },
      S: { unlocked: false, completed: false, irradiance: 1000, angleDeg: 65, cellTemp: 35 },
      E: { unlocked: false, completed: false, assembledCount: 0, totalCount: 24 },
      T: { unlocked: false, completed: false, vMax: 3.6, vMin: 2.7, regenRatio: 0.50 }, // LiFePO4 (SUB-16.01, 16.03)
      A: { unlocked: false, completed: false, concept: "catamaran", color: "#0b4f8a", cdA: 0.119 }
    };

    this.quizAnswers = {};
    this.currentPhase = "M";
    // El modo de solo lectura lo decide el servidor (rol/permiso), no la URL ni un botón (SUB-03.04).
    this.isTeacherMode = Boolean(options.soloLectura);
  }

  /** El progreso STEAM forma parte del estado del carro y se guarda con él (por usuario y proyecto, SUB-05.02, 05.05). */
  saveProgress() {
    this.onStateChange();
  }

  unlockNextPhase(currentKey) {
    const sequence = ["M", "S", "E", "T", "A"];
    const idx = sequence.indexOf(currentKey);
    if (idx !== -1) {
      this.progress[currentKey].completed = true;
      if (idx + 1 < sequence.length) {
        const nextKey = sequence[idx + 1];
        this.progress[nextKey].unlocked = true;
        this.currentPhase = nextKey;
      }
      this.onStateChange();
    }
  }

  /**
   * Antes de completar una fase el alumno explica su decisión (SUB-20.07, 20.10). Se inserta un campo en el modal
   * y se intercepta el botón principal en fase de captura: sin explicación suficiente la fase no se completa.
   */
  exigirExplicacion(fase) {
    const card = document.querySelector("#steam-modal-overlay .steam-modal-card");
    const pie = card?.querySelector(".modal-footer");
    const boton = pie?.querySelector(".btn-primary");
    if (!pie || !boton || this.isTeacherMode) return;
    const caja = document.createElement("div");
    caja.className = "explicacion-fase";
    caja.innerHTML = `<label for="explicacion-${fase}">Explica con tus palabras por qué elegiste estos valores (mín. 40 caracteres; se guarda en tu bitácora):</label>
      <textarea id="explicacion-${fase}" rows="3" maxlength="1200"></textarea><p class="nota" role="status" aria-live="polite"></p>`;
    pie.before(caja);
    const area = caja.querySelector("textarea"); const nota = caja.querySelector(".nota");
    boton.addEventListener("click", (ev) => {
      if (!explicacionSuficiente(area.value)) {
        ev.stopImmediatePropagation(); ev.preventDefault();
        nota.textContent = "Falta tu explicación: describe qué cambiaste y qué esperas que ocurra.";
        area.focus();
        return;
      }
      this.onExplicacion(fase, area.value.trim());
    }, { capture: true });
  }

  openPhaseModal(phaseKey) {
    if (!this.progress[phaseKey].unlocked && !this.isTeacherMode) {
      // Sin alert() bloqueante: aviso en la página y estado accesible (SUB-23.02).
      const aviso = document.getElementById("toast-alerta");
      if (aviso) {
        aviso.textContent = `🔒 La fase ${phaseKey} está bloqueada: completa antes las fases previas (M → S → E → T → A).`;
        aviso.classList.remove("hidden"); clearTimeout(aviso._timer); aviso._timer = setTimeout(() => aviso.classList.add("hidden"), 3400);
      }
      return;
    }

    this.currentPhase = phaseKey;

    switch (phaseKey) {
      case "M": this.renderMathModal(); break;
      case "S": this.renderScienceModal(); break;
      case "E": this.renderEngineeringBanner(); break;
      case "T": this.renderTechModal(); break;
      case "A": this.renderArtModal(); break;
    }
    if (phaseKey !== "E") this.exigirExplicacion(phaseKey);
  }

  openCurriculumModal() {
    this.removeExistingModal();
    const modal = document.createElement("div");
    modal.id = "steam-modal-overlay";
    modal.className = "steam-overlay";

    const correctCount = Object.values(this.quizAnswers).filter(Boolean).length;
    const totalQ = leccionesData.reduce((acc, m) => acc + (m.preguntas ? m.preguntas.length : 0), 0);

    modal.innerHTML = `
      <div class="steam-modal-card" style="max-width: 720px; max-height: 85vh; overflow-y: auto;">
        <div class="modal-header">
          <h2>📚 Módulos STEAM, Objetivos y Rúbrica</h2>
          <button id="modal-close-btn" class="close-x">&times;</button>
        </div>

        <div class="calc-results" style="margin-bottom: 12px;">
          <div class="kpi-mini"><span>Curso:</span><b>${objectivesData.course_title}</b></div>
          <div class="kpi-mini"><span>Cuestionario:</span><b id="quiz-score-badge">${correctCount} / ${totalQ} correctas</b></div>
        </div>

        <h3 style="font-size: 13px; color: #38bdf8; margin: 10px 0 6px;">🎯 Competencias del Alumno</h3>
        <div style="display: grid; gap: 6px; margin-bottom: 14px;">
          ${objectivesData.competencies.map(c => `
            <div style="background: rgba(255,255,255,0.05); padding: 7px 10px; border-radius: 8px; font-size: 11.5px; border-left: 3px solid #facc15;">
              <b>[${c.steam_area}] ${c.title}:</b> <span style="color:#cbd5e1;">${c.description}</span>
            </div>
          `).join("")}
        </div>

        <h3 style="font-size: 13px; color: #4ade80; margin: 10px 0 6px;">📝 Lecciones y Autoevaluación</h3>
        <div style="display: grid; gap: 10px; margin-bottom: 14px;">
          ${leccionesData.map(mod => {
            const q = mod.preguntas && mod.preguntas[0];
            const solved = this.quizAnswers[mod.id];
            return `
              <div style="background: rgba(15, 25, 42, 0.85); padding: 10px 12px; border-radius: 10px; border: 1px solid rgba(56,189,248,0.22);">
                <div style="display:flex; justify-content:space-between; font-size:12px; margin-bottom:4px;">
                  <b style="color:#facc15;">[${mod.area_steam}] ${mod.titulo}</b>
                  <span style="color:${solved ? '#4ade80' : '#94a3b8'};">${solved ? '✓ Dominado' : 'Pendiente'}</span>
                </div>
                <p style="font-size:11px; color:#cbd5e1; margin-bottom:6px;">${mod.descripcion}</p>
                <div style="font-family: monospace; font-size: 10.5px; color: #7dd3fc; margin-bottom: 8px;">
                  ${(mod.formulas || []).join("  |  ")}
                </div>
                ${q ? `
                  <div style="font-size: 11.5px; font-weight: 600; margin-bottom: 6px;">${q.pregunta}</div>
                  <div style="display: grid; gap: 4px;">
                    ${q.opciones.map((opt, oIdx) => `
                      <button class="quiz-opt-btn" data-mod="${mod.id}" data-idx="${oIdx}" data-ans="${q.respuesta_correcta}"
                        style="text-align:left; padding:5px 9px; border-radius:6px; border:1px solid rgba(255,255,255,0.14); background:rgba(255,255,255,0.06); color:#f8fafc; font-size:11px; cursor:pointer;">
                        ${String.fromCharCode(65 + oIdx)}) ${opt}
                      </button>
                    `).join("")}
                  </div>
                  <div id="quiz-fb-${mod.id}" style="font-size:11px; margin-top:6px; color:#86efac;">
                    ${solved ? '✓ ' + q.explicacion : ''}
                  </div>
                ` : ""}
              </div>
            `;
          }).join("")}
        </div>

        <h3 style="font-size: 13px; color: #fbbf24; margin: 10px 0 6px;">📊 Rúbrica de Evaluación</h3>
        <div style="display: grid; gap: 6px;">
          ${rubricsData.criteria.map(cr => `
            <div style="background: rgba(255,255,255,0.04); padding: 7px 10px; border-radius: 8px; font-size: 11px;">
              <b>${cr.area} (${cr.weight_pct}%):</b>
              <span style="color:#4ade80;"> Experto:</span> <span style="color:#cbd5e1;">${cr.levels["4"]}</span>
            </div>
          `).join("")}
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    document.getElementById("modal-close-btn").addEventListener("click", () => this.removeExistingModal());

    modal.querySelectorAll(".quiz-opt-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (this.isTeacherMode) return;
        const modId = btn.getAttribute("data-mod");
        const chosen = parseInt(btn.getAttribute("data-idx"), 10);
        const correct = parseInt(btn.getAttribute("data-ans"), 10);
        const modObj = leccionesData.find((m) => m.id === modId);
        this.onCuestionario(modId, chosen);
        const fbEl = document.getElementById(`quiz-fb-${modId}`);

        if (chosen === correct) {
          this.quizAnswers[modId] = true;
          btn.style.background = "rgba(34, 197, 94, 0.35)";
          btn.style.borderColor = "#4ade80";
          if (fbEl && modObj?.preguntas?.[0]) {
            fbEl.style.color = "#4ade80";
            fbEl.innerText = "✓ Correcto: " + modObj.preguntas[0].explicacion;
          }
        } else {
          btn.style.background = "rgba(239, 68, 68, 0.35)";
          btn.style.borderColor = "#f87171";
          if (fbEl) {
            fbEl.style.color = "#fca5a5";
            fbEl.innerText = "✗ " + (modObj?.preguntas?.[0] ? retroalimentacion(modObj.preguntas[0], chosen).texto : "Revisa la lección e intenta de nuevo."); // SUB-20.08
          }
        }
        const okCount = Object.values(this.quizAnswers).filter(Boolean).length;
        const scoreEl = document.getElementById("quiz-score-badge");
        if (scoreEl) scoreEl.innerText = `${okCount} / ${totalQ} correctas`;
        this.saveProgress();
        this.onStateChange();
      });
    });
  }

  renderMathModal() {
    this.removeExistingModal();
    const modal = document.createElement("div");
    modal.id = "steam-modal-overlay";
    modal.className = "steam-overlay";
    modal.innerHTML = `
      <div class="steam-modal-card">
        <div class="modal-header">
          <h2>📐 ${t("phases.M", "Fase M: Matemáticas")} - Relación de Transmisión</h2>
          <button id="modal-close-btn" class="close-x">&times;</button>
        </div>
        <p class="modal-intro">
          Calcula la relación de reducción <i>G</i> para que el motor BLDC entregue el par suficiente para vencer la resistencia a la rodadura y acelerar el monoplaza.
        </p>
        <div class="calc-box">
          <div class="calc-row">
            <label>Relación de Transmisión (G = d_corona / d_piñón):</label>
            <input type="range" id="input-gear-ratio" min="2.0" max="8.0" step="0.1" value="${this.progress.M.gearRatio}" />
            <span id="val-gear-ratio" class="highlight-val">${this.progress.M.gearRatio} : 1</span>
          </div>
          <div class="calc-results">
            <div class="kpi-mini"><span>Par en Ruedas (τ_w = τ_m · G · η):</span><b id="calc-wheel-torque">0 N·m</b></div>
            <div class="kpi-mini"><span>Velocidad Máxima Teórica (v_max):</span><b id="calc-vmax">0 km/h</b></div>
            <div class="kpi-mini"><span>Fuerza de Tracción Disponible:</span><b id="calc-ftrac">0 N</b></div>
          </div>
          <div id="math-feedback" class="feedback-msg">Ajusta la relación para obtener al menos 250 N·m en rueda y v_max > 70 km/h.</div>
        </div>
        <div class="modal-footer">
          <button id="btn-valida-math" class="btn-primary" ${this.isTeacherMode ? 'disabled title="Modo Profesor (Lectura)"' : ''}>
            ${this.progress.M.completed ? 'Actualizar y Continuar' : 'Validar Cálculo y Desbloquear Fase S'}
          </button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    const slider = document.getElementById("input-gear-ratio");
    const valText = document.getElementById("val-gear-ratio");
    const resTorque = document.getElementById("calc-wheel-torque");
    const resVmax = document.getElementById("calc-vmax");
    const resFtrac = document.getElementById("calc-ftrac");
    const feedback = document.getElementById("math-feedback");

    const updateCalc = () => {
      const N = parseFloat(slider.value);
      valText.innerText = `${N.toFixed(1)} : 1`;
      const motorTorque = 82;
      const eta = 0.96;
      const r = 0.28;
      const wheelTorque = motorTorque * N * eta;
      const F_trac = wheelTorque / r;
      const maxMotorRpm = 4800;
      const wheelRpm = maxMotorRpm / N;
      const vmax = (wheelRpm * 2 * Math.PI * r * 60) / 1000;

      resTorque.innerText = `${Math.round(wheelTorque)} N·m`;
      resVmax.innerText = `${Math.round(vmax)} km/h`;
      resFtrac.innerText = `${Math.round(F_trac)} N`;

      if (wheelTorque >= 250 && vmax >= 70) {
        feedback.className = "feedback-msg success";
        feedback.innerText = "✓ Excelente: Balance óptimo entre torque de aceleración y velocidad crucero en recta.";
      } else if (wheelTorque < 250) {
        feedback.className = "feedback-msg warning";
        feedback.innerText = "⚠️ Par en rueda insuficiente para arranque o pendientes suaves. Aumenta G.";
      } else {
        feedback.className = "feedback-msg warning";
        feedback.innerText = "⚠️ Reducción muy corta; la velocidad máxima queda restringida por debajo de 70 km/h.";
      }
      this.onGearRatioChange(N);
    };

    slider.addEventListener("input", updateCalc);
    updateCalc();

    document.getElementById("modal-close-btn").addEventListener("click", () => this.removeExistingModal());
    document.getElementById("btn-valida-math").addEventListener("click", () => {
      this.progress.M.gearRatio = parseFloat(slider.value);
      this.onGearRatioChange(this.progress.M.gearRatio);
      this.unlockNextPhase("M");
      this.removeExistingModal();
    });
  }

  renderScienceModal() {
    this.removeExistingModal();
    const modal = document.createElement("div");
    modal.id = "steam-modal-overlay";
    modal.className = "steam-overlay";
    modal.innerHTML = `
      <div class="steam-modal-card">
        <div class="modal-header">
          <h2>☀️ ${t("phases.S", "Fase S: Ciencia")} - Laboratorio Fotovoltaico</h2>
          <button id="modal-close-btn" class="close-x">&times;</button>
        </div>
        <p class="modal-intro">
          Explora cómo la irradiancia espectral, el ángulo solar y la temperatura afectan la generación eléctrica real de los paneles curvos monocristalinos (4 m²).
        </p>
        <div class="calc-box">
          <div class="calc-row">
            <label>Irradiancia Directa Normal (W/m²):</label>
            <input type="range" id="input-irradiance" min="200" max="1200" step="20" value="${this.progress.S.irradiance}" />
            <span id="val-irradiance" class="highlight-val">${this.progress.S.irradiance} W/m²</span>
          </div>
          <div class="calc-row">
            <label>Ángulo de Elevación Solar (°):</label>
            <input type="range" id="input-sun-angle" min="15" max="90" step="1" value="${this.progress.S.angleDeg}" />
            <span id="val-sun-angle" class="highlight-val">${this.progress.S.angleDeg}°</span>
          </div>
          <div class="calc-row">
            <label>Temperatura de Celda (°C):</label>
            <input type="range" id="input-cell-temp" min="20" max="75" step="1" value="${this.progress.S.cellTemp}" />
            <span id="val-cell-temp" class="highlight-val">${this.progress.S.cellTemp} °C</span>
          </div>

          <div class="calc-results">
            <div class="kpi-mini"><span>Eficiencia Térmica (η_T):</span><b id="calc-eta-solar">23.8 %</b></div>
            <div class="kpi-mini"><span>Cosecha Solar Neta (Exterior):</span><b id="calc-solar-harvest" style="color: #ffd60a;">0 W</b></div>
            <div class="kpi-mini"><span>Corriente de Carga (Bus 96V):</span><b id="calc-solar-amps">0.0 A</b></div>
          </div>
          <div id="science-feedback" class="feedback-msg">Sal del garaje para recibir luz solar directa sobre el arreglo fotovoltaico.</div>
        </div>
        <div class="modal-footer">
          <button id="btn-valida-science" class="btn-primary" ${this.isTeacherMode ? 'disabled title="Modo Profesor (Lectura)"' : ''}>
            ${this.progress.S.completed ? 'Actualizar y Continuar' : 'Validar Laboratorio y Desbloquear Fase E'}
          </button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    const sIrrad = document.getElementById("input-irradiance");
    const sAngle = document.getElementById("input-sun-angle");
    const sTemp = document.getElementById("input-cell-temp");
    const vIrrad = document.getElementById("val-irradiance");
    const vAngle = document.getElementById("val-sun-angle");
    const vTemp = document.getElementById("val-cell-temp");
    const resEta = document.getElementById("calc-eta-solar");
    const resPow = document.getElementById("calc-solar-harvest");
    const resAmps = document.getElementById("calc-solar-amps");
    const feedback = document.getElementById("science-feedback");

    const updateScience = () => {
      const G = parseFloat(sIrrad.value);
      const theta = parseFloat(sAngle.value);
      const temp = parseFloat(sTemp.value);

      vIrrad.innerText = `${G} W/m²`;
      vAngle.innerText = `${theta}°`;
      vTemp.innerText = `${temp} °C`;

      const area = 4.0;
      const etaBase = 0.238;
      const coeffT = -0.0036;
      const etaT = etaBase * (1 + coeffT * (temp - 25));
      const rad = (theta * Math.PI) / 180;
      const pSolar = G * area * etaT * Math.sin(rad) * 0.97 * 0.98;
      const amps = pSolar / 96.0;

      resEta.innerText = `${(etaT * 100).toFixed(2)} %`;
      resPow.innerText = `${Math.round(pSolar)} W`;
      resAmps.innerText = `${amps.toFixed(2)} A`;

      this.onSolarChange(G, theta, temp);

      if (pSolar >= 650) {
        feedback.className = "feedback-msg success";
        feedback.innerText = "✓ Generación solar excelente: Celdas con alto rendimiento para alimentar el bus DC.";
      } else {
        feedback.className = "feedback-msg warning";
        feedback.innerText = "⚠️ Generación baja (<650 W). Aumenta irradiancia o ángulo solar, o reduce la temperatura.";
      }
    };

    sIrrad.addEventListener("input", updateScience);
    sAngle.addEventListener("input", updateScience);
    sTemp.addEventListener("input", updateScience);
    updateScience();

    document.getElementById("modal-close-btn").addEventListener("click", () => this.removeExistingModal());
    document.getElementById("btn-valida-science").addEventListener("click", () => {
      this.progress.S.irradiance = parseFloat(sIrrad.value);
      this.progress.S.angleDeg = parseFloat(sAngle.value);
      this.progress.S.cellTemp = parseFloat(sTemp.value);
      this.unlockNextPhase("S");
      this.removeExistingModal();
    });
  }

  renderEngineeringBanner() {
    this.removeExistingModal();
    const tooltip = document.getElementById("tooltip-guia");
    if (tooltip) {
      tooltip.innerText = "🛠️ Fase E (Ingeniería): Ensambla las 24 piezas STL sobre el elevador haciendo clic/arrastre en mesas o presiona [E] / [M].";
    }
  }

  renderTechModal() {
    this.removeExistingModal();
    const modal = document.createElement("div");
    modal.id = "steam-modal-overlay";
    modal.className = "steam-overlay";
    modal.innerHTML = `
      <div class="steam-modal-card">
        <div class="modal-header">
          <h2>💻 ${t("phases.T", "Fase T: Tecnología")} - Programación BMS & Regen</h2>
          <button id="modal-close-btn" class="close-x">&times;</button>
        </div>
        <p class="modal-intro">
          Configura los límites de seguridad del BMS para el pack LiFePO4 (30 celdas en serie, 96 V nominales) y la intensidad del freno regenerativo. Rango de la química: 2,5–3,65 V por celda.
        </p>
        <div class="calc-box">
          <div class="calc-row">
            <label>Tensión Máxima de Celda (Corte por Sobrecarga):</label>
            <input type="range" id="input-bms-vmax" min="3.4" max="3.65" step="0.05" value="${this.progress.T.vMax}" />
            <span id="val-bms-vmax" class="highlight-val">${this.progress.T.vMax} V</span>
          </div>
          <div class="calc-row">
            <label>Tensión Mínima de Celda (Corte por Subtensión):</label>
            <input type="range" id="input-bms-vmin" min="2.5" max="3.0" step="0.05" value="${this.progress.T.vMin}" />
            <span id="val-bms-vmin" class="highlight-val">${this.progress.T.vMin} V</span>
          </div>
          <div class="calc-row">
            <label>Intensidad del Freno Regenerativo:</label>
            <input type="range" id="input-regen-ratio" min="0" max="85" step="5" value="${Math.round(this.progress.T.regenRatio * 100)}" />
            <span id="val-regen-ratio" class="highlight-val">${Math.round(this.progress.T.regenRatio * 100)} %</span>
          </div>
          <div class="calc-results">
            <div class="kpi-mini"><span>Energía Recuperable en Frenada:</span><b id="calc-regen-kwh" style="color: #30d158;">depende del recorrido</b></div>
            <div class="kpi-mini"><span>Ventana Segura de Operación:</span><b id="calc-bms-window">2.70V - 3.60V</b></div>
          </div>
          <div id="tech-feedback" class="feedback-msg">Valores típicos LiFePO4: carga hasta 3,6 V; descarga hasta 2,7 V.</div>
        </div>
        <div class="modal-footer">
          <button id="btn-valida-tech" class="btn-primary" ${this.isTeacherMode ? 'disabled title="Modo Profesor (Lectura)"' : ''}>
            ${this.progress.T.completed ? 'Actualizar y Continuar' : 'Guardar Firmware BMS y Desbloquear Fase A'}
          </button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    const sVmax = document.getElementById("input-bms-vmax");
    const sVmin = document.getElementById("input-bms-vmin");
    const sRegen = document.getElementById("input-regen-ratio");
    const vVmax = document.getElementById("val-bms-vmax");
    const vVmin = document.getElementById("val-bms-vmin");
    const vRegen = document.getElementById("val-regen-ratio");
    const resRegen = document.getElementById("calc-regen-kwh");
    const resWin = document.getElementById("calc-bms-window");
    const feedback = document.getElementById("tech-feedback");

    const updateTech = () => {
      const vmax = parseFloat(sVmax.value);
      const vmin = parseFloat(sVmin.value);
      const regen = parseInt(sRegen.value);

      vVmax.innerText = `${vmax.toFixed(2)} V`;
      vVmin.innerText = `${vmin.toFixed(2)} V`;
      vRegen.innerText = `${regen} %`;

      // No se promete un porcentaje fijo: se mide en el recorrido (Laboratorio → Energía) (SUB-18.10).
      resRegen.innerText = regen === 0 ? "sin regeneración" : `${regen} % del frenado pedido al motor; mídelo en pista`;
      resWin.innerText = `${vmin.toFixed(2)}V - ${vmax.toFixed(2)}V`;

      this.onBmsChange(vmax, vmin, regen / 100);

      if (vmax > 3.6) {
        feedback.className = "feedback-msg warning";
        feedback.innerText = "⚠️ Por encima de 3,6 V por celda el LiFePO4 casi no gana energía y envejece más rápido.";
      } else if (vmin < 2.6) {
        feedback.className = "feedback-msg warning";
        feedback.innerText = "⚠️ Por debajo de 2,6 V por celda se arriesga descarga profunda.";
      } else {
        feedback.className = "feedback-msg success";
        feedback.innerText = "✓ Dentro de la ventana típica del LiFePO4 (modelo didáctico, no certificación).";
      }
    };

    sVmax.addEventListener("input", updateTech);
    sVmin.addEventListener("input", updateTech);
    sRegen.addEventListener("input", updateTech);
    updateTech();

    document.getElementById("modal-close-btn").addEventListener("click", () => this.removeExistingModal());
    document.getElementById("btn-valida-tech").addEventListener("click", () => {
      this.progress.T.vMax = parseFloat(sVmax.value);
      this.progress.T.vMin = parseFloat(sVmin.value);
      this.progress.T.regenRatio = parseInt(sRegen.value) / 100;
      this.unlockNextPhase("T");
      this.removeExistingModal();
    });
  }

  renderArtModal() {
    this.removeExistingModal();
    const modal = document.createElement("div");
    modal.id = "steam-modal-overlay";
    modal.className = "steam-overlay";
    modal.innerHTML = `
      <div class="steam-modal-card">
        <div class="modal-header">
          <h2>🎨 ${t("phases.A", "Fase A: Arte")} - Carrocería & Pintura PBR</h2>
          <button id="modal-close-btn" class="close-x">&times;</button>
        </div>
        <p class="modal-intro">
          Ajusta la configuración aerodinámica del paquete exterior y personaliza el acabado PBR del monocasco catamarán UPV y carenados.
        </p>
        <div class="calc-box">
          <div class="concept-selector">
            <div class="concept-option ${this.progress.A.concept === 'bullet' ? 'selected' : ''}" data-concept="bullet" data-cda="0.105">
              <b>🏎️ Ajuste Competición</b>
              <p>Carenado cerrado y alerón mínimo drag.</p>
              <span class="cda-badge">Cd·A base: 0.105 m²</span>
            </div>
            <div class="concept-option ${this.progress.A.concept === 'catamaran' ? 'selected' : ''}" data-concept="catamaran" data-cda="0.119">
              <b>🚤 Catamarán UPV</b>
              <p>Perfil original CAD equilibrado con efecto suelo.</p>
              <span class="cda-badge">Cd·A base: 0.119 m²</span>
            </div>
            <div class="concept-option ${this.progress.A.concept === 'highdownforce' ? 'selected' : ''}" data-concept="highdownforce" data-cda="0.145">
              <b>✈️ Alta Carga NACA</b>
              <p>Mayor downforce en curvas de circuito.</p>
              <span class="cda-badge">Cd·A base: 0.145 m²</span>
            </div>
          </div>

          <div class="calc-row" style="margin-top: 15px;">
            <label>Color de Pintura PBR (Monocasco y Carenados):</label>
            <input type="color" id="input-car-color" value="${this.progress.A.color}" />
            <span id="val-color-hex" class="highlight-val">${this.progress.A.color}</span>
          </div>
        </div>
        <div class="modal-footer">
          <button id="btn-valida-art" class="btn-primary" ${this.isTeacherMode ? 'disabled title="Modo Profesor (Lectura)"' : ''}>
            ${this.progress.A.completed ? 'Aplicar Diseño y Cerrar' : 'Confirmar Diseño y Finalizar Metodología STEAM'}
          </button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    let selectedConcept = this.progress.A.concept;
    let selectedCdA = this.progress.A.cdA;
    const colorInput = document.getElementById("input-car-color");
    const colorHex = document.getElementById("val-color-hex");

    const options = modal.querySelectorAll(".concept-option");
    options.forEach(opt => {
      opt.addEventListener("click", () => {
        options.forEach(o => o.classList.remove("selected"));
        opt.classList.add("selected");
        selectedConcept = opt.getAttribute("data-concept");
        selectedCdA = parseFloat(opt.getAttribute("data-cda"));
        this.onCarroceriaChange(selectedConcept, selectedCdA, colorInput.value);
      });
    });

    colorInput.addEventListener("input", (e) => {
      colorHex.innerText = e.target.value;
      this.onCarroceriaChange(selectedConcept, selectedCdA, e.target.value);
    });

    document.getElementById("modal-close-btn").addEventListener("click", () => this.removeExistingModal());
    document.getElementById("btn-valida-art").addEventListener("click", () => {
      this.progress.A.concept = selectedConcept;
      this.progress.A.cdA = selectedCdA;
      this.progress.A.color = colorInput.value;
      this.unlockNextPhase("A");
      this.removeExistingModal();
    });
  }

  confirmReset(onConfirm) {
    this.removeExistingModal();
    const modal = document.createElement("div");
    modal.id = "steam-modal-overlay";
    modal.className = "steam-overlay";
    modal.innerHTML = `
      <div class="steam-modal-card confirm-card">
        <h3>⚠️ ${t("modals.confirm_reset_title", "¿Confirmar desarme completo?")}</h3>
        <p>${t("modals.confirm_reset_text", "Esta acción removerá las 24 piezas ensambladas del monoplaza y las devolverá a las mesas del garaje.")}</p>
        <div class="modal-buttons-row">
          <button id="btn-cancel-reset" class="btn-secondary">${t("buttons.cancel", "Cancelar")}</button>
          <button id="btn-confirm-reset" class="btn-danger">Sí, Desarmar Todo</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    document.getElementById("btn-cancel-reset").addEventListener("click", () => this.removeExistingModal());
    document.getElementById("btn-confirm-reset").addEventListener("click", () => {
      this.removeExistingModal();
      onConfirm();
    });
  }

  showMissionModal(success, telemetry, onAction, onContinue) {
    this.removeExistingModal();
    const modal = document.createElement("div");
    modal.id = "steam-modal-overlay";
    modal.className = "steam-overlay";
    modal.innerHTML = `
      <div class="steam-modal-card result-card ${success ? 'success' : 'fail'}">
        <h2>${success ? '🏆 ' + t("modals.mission_success_title", "¡Misión Solar Cumplida!") : '❌ ' + t("modals.mission_fail_title", "Misión No Superada")}</h2>
        <p>
          ${success
            ? t("modals.mission_success_text", "El monoplaza solar completó con éxito el recorrido por la avenida UPV manteniendo un balance energético positivo y alta estabilidad.")
            : t("modals.mission_fail_text", "El monoplaza agotó la carga de batería antes de completar el recorrido o sufrió daños críticos.")
          }
        </p>
        <div class="telemetry-summary">
          <div>Distancia: <b>${telemetry.distanceM} m</b></div>
          <div>Velocidad Actual: <b>${telemetry.speedKmh} km/h</b></div>
          <div>Batería Final (SoC): <b>${telemetry.batterySoc} %</b></div>
          <div>Energía Solar (P_pv): <b>${telemetry.solarPowerW} W</b></div>
        </div>
        <div class="modal-buttons-row">
          ${success && onContinue ? `<button id="btn-result-continue" type="button" class="btn-secondary">${t("buttons.keep_driving", "Seguir conduciendo")}</button>` : ""}
          <button id="btn-result-action" type="button" class="btn-primary">${t("buttons.back_workshop", "Volver al Taller")}</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
    // Se cierra primero el aviso; si la acción fallara, el aviso ya no bloquea la pantalla (antes quedaba atascado).
    document.getElementById("btn-result-action").addEventListener("click", () => {
      this.removeExistingModal();
      try { if (onAction) onAction(); } catch (err) { console.error("Error al volver al taller:", err); }
    });
    document.getElementById("btn-result-continue")?.addEventListener("click", () => {
      this.removeExistingModal();
      try { if (onContinue) onContinue(); } catch (err) { console.error(err); }
    });
    document.getElementById("btn-result-action").focus();
  }

  removeExistingModal() {
    const old = document.getElementById("steam-modal-overlay");
    if (old) old.remove();
  }
}
