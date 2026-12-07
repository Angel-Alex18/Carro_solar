// Puerto de integración con la plataforma STEAM (ESP-02 «Interfaz que el carro espera de STEAM»).
//
// Todo acceso a datos académicos pasa por aquí. Hay dos implementaciones:
//  - PuertoLocal:      habla con el servidor de DEMOSTRACIÓN (server.js + server/api.js).
//  - PuertoPlataforma: envuelve el objeto que STEAM inyecte en `globalThis.STEAM.puerto` con los mismos métodos.
//                      Mientras STEAM no entregue su contrato, esta clase solo valida y delega. [CONFIRMAR-STEAM]
//
// La identidad NUNCA se envía desde aquí: la decide el servidor con la sesión (ESP-03).

export const METODOS_PUERTO = Object.freeze(['contexto', 'cargarTrabajo', 'guardarTrabajo', 'estadoProyecto', 'listarEntregas', 'entregar', 'disenoEntregado', 'revisarEntrega', 'listarAlumnos', 'enviarEventos', 'leerAvance', 'guardarAvance', 'cerrarSesion', 'revisionesLecciones', 'revisarLeccion', 'leccionesGrupo', 'registrarUsoLeccion', 'guardarCuestionario']);

export class ErrorPuerto extends Error {
  constructor(estado, cuerpo) { super(cuerpo?.mensaje || `Error ${estado}`); this.estado = estado; this.codigo = cuerpo?.error ?? null; this.cuerpo = cuerpo ?? null; }
  get sesionVencida() { return this.estado === 401; }
  get conflicto() { return this.estado === 409; }
  get prohibido() { return this.estado === 403; }
}

const qsAlumno = (alumno) => (alumno ? `?alumno=${encodeURIComponent(alumno)}` : '');

export class PuertoLocal {
  constructor({ fetchImpl = globalThis.fetch?.bind(globalThis), base = '' } = {}) { this.fetch = fetchImpl; this.base = base; this.tipo = 'local'; }
  async _pedir(ruta, { method = 'GET', body, raw, keepalive = false } = {}) {
    const r = await this.fetch(this.base + ruta, {
      method, credentials: 'same-origin', cache: 'no-store', keepalive,
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : raw !== undefined ? { 'Content-Type': 'application/x-ndjson' } : {},
      body: raw ?? (body === undefined ? undefined : JSON.stringify(body))
    });
    let j = null; try { j = await r.json(); } catch { /* sin cuerpo */ }
    if (!r.ok) throw new ErrorPuerto(r.status, j);
    return j;
  }
  contexto(alumnoConsultado) { return this._pedir(`api/contexto${qsAlumno(alumnoConsultado)}`); }
  cargarTrabajo(alumno) { return this._pedir(`api/guardado${qsAlumno(alumno)}`); }
  guardarTrabajo(snapshot, { revisionBase = null, origen = 'manual', keepalive = false } = {}) { return this._pedir('api/guardado', { method: 'POST', body: { snapshot, revision_base: revisionBase, origen }, keepalive }); }
  estadoProyecto(alumno) { return this._pedir(`api/estado-proyecto${qsAlumno(alumno)}`); }
  listarEntregas(alumno) { return this._pedir(`api/entregas${qsAlumno(alumno)}`); }
  entregar(entrega) { return this._pedir('api/entregas', { method: 'POST', body: entrega }); }
  disenoEntregado(entregaId, alumno) { return this._pedir(`api/entregas/${encodeURIComponent(entregaId)}/diseno${qsAlumno(alumno)}`); }
  revisarEntrega(entregaId, alumno, cuerpo) { return this._pedir(`api/entregas/${encodeURIComponent(entregaId)}/revision${qsAlumno(alumno)}`, { method: 'POST', body: cuerpo }); }
  listarAlumnos() { return this._pedir('api/alumnos'); }
  enviarEventos(lineasJSONL, { keepalive = false } = {}) { return this._pedir('api/telemetry', { method: 'POST', raw: lineasJSONL, keepalive }); }
  leerAvance(alumno) { return this._pedir(`api/avance${qsAlumno(alumno)}`); }
  guardarAvance(cuerpo) { return this._pedir('api/avance', { method: 'POST', body: cuerpo }); }
  cerrarSesion() { return this._pedir('api/sesion', { method: 'DELETE' }); }
  revisionesLecciones(alumno) { return this._pedir(`api/lecciones/revisiones${qsAlumno(alumno)}`); }
  revisarLeccion(alumno, cuerpo) { return this._pedir(`api/lecciones/revisiones${qsAlumno(alumno)}`, { method: 'POST', body: cuerpo }); }
  leccionesGrupo() { return this._pedir('api/lecciones/grupo'); }
  guardarCuestionario(respuestas) { return this._pedir('api/cuestionario', { method: 'POST', body: { respuestas } }); }
  registrarUsoLeccion(autorId, leccionId) { return this._pedir('api/lecciones/uso', { method: 'POST', body: { autor_id: autorId, leccion_id: leccionId } }); }
}

export class PuertoPlataforma {
  constructor(impl) {
    const faltan = METODOS_PUERTO.filter((m) => typeof impl?.[m] !== 'function');
    if (faltan.length) throw new Error(`El puerto de STEAM no implementa: ${faltan.join(', ')}`);
    this.impl = impl; this.tipo = 'plataforma';
    for (const m of METODOS_PUERTO) this[m] = (...a) => impl[m](...a);
  }
}

let actual = null;
/** Devuelve el puerto activo: el de STEAM si la plataforma lo inyecta; si no, el del servidor local. */
export function puerto() {
  if (!actual) actual = globalThis.STEAM?.puerto ? new PuertoPlataforma(globalThis.STEAM.puerto) : new PuertoLocal();
  return actual;
}
export function usarPuerto(p) { actual = p; return p; }
