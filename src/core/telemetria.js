// Telemetría educativa (área 21: SUB-21.01–21.04).
//  - FÍSICA: muestras de conducción (velocidad, SoC, potencia). Se agregan por sesión y NO son evidencia.
//  - EDUCATIVA: predicciones, experimentos, cuestionario, explicaciones, entregas. Llevan evento_id, sesión y actividad.
// La identidad la añade el servidor (nunca se envía desde aquí).
export const ESQUEMA_TELEMETRIA = 'carro-telemetria/1';
export const EVENTOS_EDUCATIVOS = Object.freeze(['prediccion', 'experimento', 'cuestionario_respuesta', 'explicacion', 'fase_completada', 'montaje', 'entrega', 'leccion']);

const nuevoId = () => { try { if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID(); } catch { /* sin crypto */ } return `ev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`; };

export class TelemetriaCarro {
  constructor({ puertoImpl = null, sesionId = nuevoId(), maxCola = 500 } = {}) {
    this.puerto = puertoImpl; this.sesion = sesionId; this.cola = []; this.maxCola = maxCola; this.contexto = {}; this.fisica = { muestras: 0, distanciaM: 0, velocidadMaxKmh: 0 };
  }
  setContexto(c) { this.contexto = { ...this.contexto, ...c }; }
  /** Evento educativo: siempre con evento_id (el servidor lo acepta una sola vez) (SUB-21.04). */
  educativo(tipo, datos = {}) {
    if (!EVENTOS_EDUCATIVOS.includes(tipo)) throw new RangeError(`Evento educativo desconocido: ${tipo}`);
    const ev = { esquema: ESQUEMA_TELEMETRIA, clase: 'educativa', evento: tipo, evento_id: nuevoId(), ts: new Date().toISOString(), sesion: this.sesion, ...this.contexto, ...datos };
    this.cola.push(ev); if (this.cola.length > this.maxCola) this.cola.shift();
    return ev;
  }
  /** Muestra física: solo se agrega (no viaja muestra a muestra) (SUB-21.02). */
  fisicaMuestra(t) { this.fisica.muestras++; this.fisica.distanciaM = t.distanceM ?? this.fisica.distanciaM; this.fisica.velocidadMaxKmh = Math.max(this.fisica.velocidadMaxKmh, t.speedKmh ?? 0); }
  resumenFisico() { return { esquema: ESQUEMA_TELEMETRIA, clase: 'fisica', evento: 'resumen_conduccion', evento_id: nuevoId(), ts: new Date().toISOString(), sesion: this.sesion, ...this.contexto, ...this.fisica }; }
  /** Envía la cola; los confirmados se retiran, el resto se reintenta (reenviar no duplica). */
  async enviar() {
    if (!this.puerto || !this.cola.length) return { enviados: 0 };
    const lote = this.cola.slice(0, 100);
    try {
      const r = await this.puerto.enviarEventos(lote.map((e) => JSON.stringify(e)).join('\n'));
      const ok = new Set(r?.aceptados ?? lote.map((e) => e.evento_id));
      this.cola = this.cola.filter((e) => !ok.has(e.evento_id));
      return { enviados: ok.size };
    } catch { return { enviados: 0, pendientes: this.cola.length }; }
  }
}
