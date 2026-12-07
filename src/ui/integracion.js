// Integración del carro con STEAM (o el servidor de demostración) y paneles nuevos.
// app.js crea la escena y llama a `iniciarIntegracion()`; aquí viven sesión, guardado, docente, entrega, bitácora,
// importación con vista previa, laboratorio de experimentos, reto y preferencias. Sin Babylon.
import { h, limpiar, abrirDialogo } from './dom.js';
import { t } from '../../i18n/index.js';
import { puerto, ErrorPuerto } from '../core/puerto-steam.js';
import { configurarAlmacen, almacen, almacenDispositivo, clavesHeredadas, CLAVES_HEREDADAS } from '../core/almacen-usuario.js';
import { iniciarAutoguardado, cargar, TEXTO_ESTADO, CLAVE_PENDIENTE } from '../core/guardado.js';
import { validarEstado, migrarDesdeV4, estadoInicial } from '../core/estado-carro.js';
import { analizarImportacion, tamanoAceptable, exportarJson, exportarCsv, MAX_BYTES_ARCHIVO } from '../core/importacion.js';
import { evaluar } from '../core/evaluacion.js';
import { TelemetriaCarro } from '../core/telemetria.js';
import { crearEntrada, buscar, TIPOS_ENTRADA, TEMAS } from '../core/bitacora.js';
import { crearLeccion, corregirLeccion, versionActual, buscarLecciones, cargarLecciones, upsertLeccion, estadoLeccion, CAMPOS_LECCION, ESTADOS_LECCION } from '../core/lecciones.js';
import { PREGUNTAS_ENTREGA, MIN_RESPUESTA, ESTADOS_ENTREGA, nuevaClave, resultadosDisponibles, prediccionesDisponibles, prepararEntrega, puedeEntregar } from '../core/entrega.js';
import { recorrido, compararRelaciones, compararFrenadas, compararOrientacion, curvaParVelocidad, velocidadTeoricaKmh, registrarExperimento, contradice, crearVehiculo } from '../core/experimentos.js';
import { RETO, ACTIVIDADES, RUTAS, MODOS, TRANSFERENCIA, justificacionRequisitos } from '../core/pedagogia.js';
import { CONSECUENCIAS } from '../core/danos.js';
import { CONCEPTOS_CARROCERIA } from '../core/vehiculo.js';

const fecha = (iso) => { if (!iso) return '—'; const d = new Date(iso); return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString(); };
const leerLista = (clave) => { try { const v = JSON.parse(almacen().getItem(clave) ?? '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };
const escribirLista = (clave, lista) => almacen().setItem(clave, JSON.stringify(lista.slice(-200)));

/** Contexto de identidad desde el servidor (SUB-03.01–03.05). Sin servidor: modo local sin cuenta, con aviso. */
export async function obtenerContexto() {
  const params = new URLSearchParams(location.search);
  const alumno = params.get('alumno'); const proyecto = params.get('proyecto') ?? 'carro-solar';
  // Dentro de STEAM la plataforma inyecta su puerto (globalThis.STEAM.puerto): identidad, rol y alumno consultado vienen de ella (SUB-03.01, 03.02).
  if (globalThis.STEAM?.puerto) return puerto().contexto({ proyecto, alumno });
  try {
    const qs = new URLSearchParams({ proyecto, ...(alumno ? { alumno } : {}) });
    const r = await fetch(`api/contexto?${qs}`, { credentials: 'same-origin', cache: 'no-store' });
    const j = await r.json().catch(() => null);
    if (r.status === 401) { location.href = `${j?.urls?.acceso ?? 'sesion.html'}?volver=${encodeURIComponent(location.pathname + location.search)}`; throw Object.assign(new Error(t('errores.sin_sesion', 'Inicia sesión para continuar.')), { codigo: 'SIN_SESION' }); }
    if (!r.ok) throw Object.assign(new Error(j?.mensaje ?? t('errores.sin_permiso', 'No tienes permiso para abrir este trabajo.')), { codigo: 'SIN_PERMISO' });
    return j;
  } catch (e) {
    if (e.codigo) throw e;
    return { proyecto_id: 'carro-solar', usuario: { id: 'local', nombre: t('sesion.sin_servidor', 'Sin servidor'), rol: 'alumno' }, alumnoConsultado: null, soloLectura: false, sinServidor: true, urls: { catalogo: 'catalogo.html', panel: 'catalogo.html', salir: 'sesion.html' } };
  }
}

/**
 * @param {{ ctx, obtenerEstado: () => object, aplicarEstado: (estado, op?) => string[], aviso: (msg) => void, motorActual: () => object }} app
 */
export function iniciarIntegracion(app) {
  const { ctx } = app;
  configurarAlmacen({ proyecto: ctx.proyecto_id, usuario: ctx.usuario.id, memoria: Boolean(ctx.soloLectura) });
  const telemetria = new TelemetriaCarro({ puertoImpl: ctx.sinServidor ? null : puerto() });
  const ui = { estado: null, trabajo: null, auto: null };

  // ---------------------------------------------------------------- barra de sesión (SUB-03.07–03.09, 05.07, 05.08)
  const indicador = h('span', { id: 'autosave-text', role: 'status', 'aria-live': 'polite' }, '…');
  const pill = document.getElementById('autosave-status');
  if (pill) { pill.title = t('guardado.titulo', 'Estado del guardado en el servidor'); limpiar(pill).append(h('span', { class: 'autosave-dot' }), indicador); }
  const reintentar = h('button', { type: 'button', class: 'btn-storage', hidden: true, onclick: () => ui.auto?.reintentar?.() }, t('guardado.reintentar', '↻ Reintentar'));
  pill?.after(reintentar);
  const rolBtn = document.getElementById('btn-toggle-role');
  if (rolBtn) { // el rol lo decide el servidor: ya no se activa «profesor» con un clic (SUB-03.04)
    const rotulo = { alumno: t('roles.alumno', 'Alumno'), docente: t('roles.docente', 'Docente · solo lectura'), administrador: t('roles.admin', 'Administración · solo lectura') }[ctx.usuario.rol] ?? ctx.usuario.rol;
    rolBtn.replaceWith(h('span', { id: 'btn-toggle-role', class: `badge-role ${ctx.soloLectura ? 'teacher' : ''}`, title: ctx.usuario.nombre }, `${ctx.usuario.rol === 'alumno' ? '👨‍🎓' : '👨‍🏫'} ${ctx.usuario.nombre} · ${rotulo}`));
  }
  const salir = async (destino) => { if (!ctx.soloLectura) { try { await ui.auto?.guardarAhora?.(true, 'salida'); } catch { /* se intentó */ } } location.href = destino; };
  const nav = h('nav', { class: 'carro-nav-sesion', 'aria-label': t('sesion.navegacion', 'Navegación de la plataforma') },
    h('a', { href: ctx.urls?.catalogo ?? 'catalogo.html', class: 'btn-storage', onclick: (e) => { e.preventDefault(); salir(ctx.urls?.catalogo ?? 'catalogo.html'); } }, t('sesion.catalogo', '← Catálogo')),
    h('a', { href: ctx.urls?.panel ?? 'catalogo.html', class: 'btn-storage', onclick: (e) => { e.preventDefault(); salir(ctx.urls?.panel ?? 'catalogo.html'); } }, t('sesion.panel', 'Mi panel')),
    ctx.sinServidor ? null : h('button', { type: 'button', class: 'btn-storage', onclick: async () => { if (!ctx.soloLectura) await ui.auto?.guardarAhora?.(true, 'salida'); try { await puerto().cerrarSesion(); } catch { /* demo */ } location.href = ctx.urls?.salir ?? 'sesion.html'; } }, t('sesion.salir', 'Salir')));
  document.querySelector('.top-right-actions')?.prepend(nav);

  function pintarEstado(info) {
    const txt = info.estado === 'guardado' ? (info.revision > 0 ? `${TEXTO_ESTADO.guardado} · ${fecha(info.ts_servidor)} · rev. ${info.revision}` : t('guardado.nada', 'Aún no hay nada guardado')) : (info.texto ?? info.estado);
    indicador.textContent = ctx.sinServidor ? t('guardado.local', 'Sin servidor: solo en este equipo') : txt;
    pill?.setAttribute('data-estado', info.estado);
    pill?.querySelector('.autosave-dot')?.classList.toggle('saved', info.estado === 'guardado');
    reintentar.hidden = !['local', 'sesion_vencida'].includes(info.estado);
    if (info.estado === 'conflicto') abrirDialogo({ titulo: t('guardado.conflicto', 'Tu trabajo cambió en otro lugar'), contenido: h('p', {}, t('guardado.conflicto_texto', 'El servidor tiene una versión más reciente (otro equipo o pestaña). Elige qué conservar.')), acciones: [
      [t('guardado.usar_servidor', 'Usar la del servidor'), async () => { await ui.auto.resolverConflicto('servidor', info.revisionServidor); await cargarInicial(); }, true],
      [t('guardado.conservar', 'Conservar la mía'), async () => { await ui.auto.resolverConflicto('mio', info.revisionServidor); }]] });
    if (info.estado === 'sesion_vencida') abrirDialogo({ titulo: t('guardado.sesion_vencida', 'Tu sesión venció'), contenido: h('p', {}, t('guardado.sesion_vencida_texto', 'Tus cambios siguen en este equipo. Inicia sesión en otra pestaña con la MISMA cuenta y pulsa Reintentar.')), acciones: [
      [t('guardado.abrir_acceso', 'Abrir inicio de sesión'), () => { open(`${ctx.urls?.acceso ?? 'sesion.html'}?ventana=1`, '_blank'); return false; }],
      [t('guardado.reintentar', '↻ Reintentar'), reintentarMismaCuenta, true]] });
  }
  async function reintentarMismaCuenta() {
    try { const n = await puerto().contexto(); if (n.usuario.id !== ctx.usuario.id) { app.aviso(t('guardado.otra_cuenta', 'Entraste con otra cuenta: tus cambios NO se enviaron a ella.')); return false; } const r = await ui.auto.reintentar(); app.aviso(r.ok ? t('guardado.ok', 'Cambios guardados.') : t('guardado.no', 'Aún no se pudo guardar.')); }
    catch { app.aviso(t('guardado.sin_sesion', 'Todavía no hay sesión válida.')); return false; }
  }

  // ---------------------------------------------------------------- carga inicial (SUB-06.01) y autoguardado (SUB-05.05–05.10)
  async function cargarInicial() {
    if (ctx.sinServidor) {
      const local = leerEstadoLocal();
      const estado = local ?? estadoInicial();
      app.aplicarEstado(estado); ui.estado = estado; return { estado, origen: local ? 'local' : 'nuevo' };
    }
    if (ctx.usuario.rol !== 'alumno' && !ctx.alumnoConsultado) { app.aplicarEstado(estadoInicial()); return { estado: null, origen: 'docente-sin-alumno' }; }
    const res = await cargar({ proyecto_id: ctx.proyecto_id, alumno_id: ctx.alumnoConsultado?.id ?? null });
    ui.trabajo = res; ui.alCargar?.();
    let datos = res.pendienteLocal && !ctx.soloLectura ? res.pendienteLocal.snapshot : res.snapshot;
    if (!datos) { app.aplicarEstado(estadoInicial()); if (!ctx.soloLectura) ofrecerMigracion(); app.aviso(ctx.soloLectura ? t('trabajo.alumno_sin', 'Este alumno aún no tiene trabajo guardado.') : t('trabajo.sin', 'Sin trabajo guardado: empieza a ensamblar.')); return { estado: null, origen: 'nuevo' }; }
    const v = validarEstado(datos);
    if (!v.ok) { app.aviso(`${t('trabajo.parcial', 'Restauración parcial')}: ${v.errores.slice(0, 3).join(' · ')}`); return { estado: null, origen: 'invalido' }; }
    const problemas = app.aplicarEstado(v.estado) ?? [];
    if (problemas.length) app.aviso(`${t('trabajo.parcial', 'Restauración parcial')}: ${problemas.join(' · ')}`);
    ui.estado = v.estado;
    if (res.conflictoLocal && !ctx.soloLectura) abrirDialogo({ titulo: t('guardado.copia_antigua', 'Hay cambios antiguos en este equipo'), contenido: h('p', {}, t('guardado.copia_antigua_texto', 'Este equipo guardó cambios sobre una versión anterior a la del servidor. Se cargó la del servidor.')), acciones: [
      [t('guardado.descartar', 'Descartar los de este equipo'), () => almacen().removeItem(CLAVE_PENDIENTE), true],
      [t('guardado.usar_equipo', 'Usar los de este equipo'), async () => { const w = validarEstado(res.conflictoLocal.snapshot); if (w.ok) { app.aplicarEstado(w.estado); await ui.auto?.guardarAhora(true, 'recuperacion'); } }]] });
    return { estado: v.estado, origen: res.origen };
  }
  function leerEstadoLocal() { try { const v = validarEstado(JSON.parse(almacen().getItem('estado') ?? 'null')); return v.ok ? v.estado : null; } catch { return null; } }

  function iniciarGuardado() {
    if (ctx.sinServidor) {
      const guardarLocal = () => { if (!ctx.soloLectura) almacen().setItem('estado', JSON.stringify(app.obtenerEstado())); pintarEstado({ estado: 'local' }); };
      ui.auto = { notificarCambio: guardarLocal, guardarAhora: async () => { guardarLocal(); return { ok: false, local: true }; }, revision: () => 0, hayPendientes: () => false, estado: () => 'local' };
      pintarEstado({ estado: 'local' }); return ui.auto;
    }
    ui.auto = iniciarAutoguardado(() => app.obtenerEstado(), { proyecto_id: ctx.proyecto_id, soloLectura: ctx.soloLectura, revisionInicial: ui.trabajo?.revision ?? 0, tsInicial: ui.trabajo?.ts_servidor ?? null, intervaloMs: 20000, debounceMs: 1500, alCambiarEstado: (i) => { telemetria.setContexto({ revision: i.revision }); pintarEstado(i); } });
    if (ui.trabajo?.pendienteLocal) void ui.auto.guardarAhora(true, 'recuperacion');
    addEventListener('beforeunload', (e) => { if (!ctx.soloLectura && ui.auto?.hayPendientes?.() && ui.auto.estado() !== 'guardado') { e.preventDefault(); e.returnValue = ''; } });
    setInterval(() => void telemetria.enviar(), 15000);
    return ui.auto;
  }

  /** Migración EXPLÍCITA del avance local previo (v3/v4 sin cuenta) (SUB-06.10). */
  function ofrecerMigracion() {
    const encontradas = clavesHeredadas(); if (!encontradas.montaje) return;
    abrirDialogo({ titulo: t('migracion.titulo', 'Hay avance de una versión anterior en este navegador'), contenido: h('p', {}, t('migracion.texto', 'Se encontró un avance guardado sin cuenta. ¿Quieres importarlo a tu trabajo? (No se hace solo: podría ser de otra persona.)')), acciones: [
      [t('migracion.importar', 'Importar a mi cuenta'), async () => {
        try { const v4 = JSON.parse(localStorage.getItem(CLAVES_HEREDADAS.montaje[0])); const s3 = JSON.parse(localStorage.getItem(CLAVES_HEREDADAS.steam[0]) ?? 'null'); const r = migrarDesdeV4(v4, s3);
          if (!r.ok) { app.aviso(r.errores.join(' · ')); return; } app.aplicarEstado(r.estado); await ui.auto?.guardarAhora(true, 'importacion'); app.aviso(t('migracion.ok', 'Avance importado.')); } catch (e) { app.aviso(e.message); } }, true],
      [t('comun.ahora_no', 'Ahora no'), null]] });
  }

  // ---------------------------------------------------------------- docente (SUB-09.01–09.10)
  if (ctx.usuario.rol !== 'alumno') {
    const al = ctx.alumnoConsultado;
    const info = h('span', {});
    const aviso = h('button', { type: 'button', class: 'btn-storage', hidden: true, onclick: async () => { aviso.hidden = true; await cargarInicial(); pintarInfo(); } }, t('docente.version_nueva', '↻ Hay una versión más reciente · Actualizar'));
    const pintarInfo = () => { info.textContent = al ? ` · ${t('docente.proyecto', 'Proyecto')}: Carro solar · ${t('docente.guardado', 'Guardado')}: ${fecha(ui.trabajo?.ts_servidor)} · rev. ${ui.trabajo?.revision ?? 0}` : ''; };
    const banner = h('div', { id: 'banner-docente', class: 'banner-docente', role: 'status' },
      h('b', {}, ctx.usuario.rol === 'administrador' ? t('docente.admin', 'ADMINISTRACIÓN · SOLO LECTURA') : t('docente.modo', 'MODO DOCENTE · SOLO LECTURA')), ' ',
      al ? [t('docente.alumno', 'Alumno'), ': ', h('b', {}, al.nombre), info, ' ', h('button', { type: 'button', class: 'btn-storage', onclick: () => abrirResumenAlumno() }, t('docente.ver_resumen', 'Parámetros y resultados'))]
        : [t('docente.elige', 'Elige un alumno:'), ' ', h('button', { type: 'button', class: 'btn-storage', onclick: () => abrirListaAlumnos() }, t('docente.lista', 'Lista de alumnos'))],
      ' ', h('small', {}, t('docente.camara', 'Puedes mover las cámaras y conducir una copia temporal: nada se guarda.')), aviso);
    document.body.append(banner); ui.alCargar = pintarInfo; pintarInfo();
    if (al) setInterval(async () => { try { const r = await puerto().cargarTrabajo(al.id); if ((r.revision ?? 0) > (ui.trabajo?.revision ?? 0)) aviso.hidden = false; } catch { /* siguiente ciclo */ } }, 20000);
  }
  async function abrirListaAlumnos() {
    let alumnos = []; try { alumnos = (await puerto().listarAlumnos()).alumnos ?? []; } catch (e) { app.aviso(e.message); }
    abrirDialogo({ titulo: t('docente.lista', 'Lista de alumnos'), contenido: h('table', { class: 'tabla-carro' }, h('tr', {}, h('th', {}, 'Alumno'), h('th', {}, 'Grupo'), h('th', {}, 'Estado'), h('th', {}, '')),
      alumnos.map((a) => h('tr', {}, h('td', {}, a.nombre), h('td', {}, a.grupo ?? ''), h('td', {}, ESTADOS_ENTREGA[a.estado] ?? a.estado), h('td', {}, h('a', { href: `index.html?proyecto=carro-solar&alumno=${encodeURIComponent(a.id)}` }, t('docente.abrir', 'Abrir')))))) });
  }
  function abrirResumenAlumno() {
    const e = app.obtenerEstado(); const ev = evaluar({ estado: e });
    const c = e.configuracion; const u = e.resultados.ultimaConduccion;
    abrirDialogo({ titulo: `${t('docente.resumen', 'Parámetros y resultados')} · ${ctx.alumnoConsultado?.nombre ?? ''}`, contenido: [
      h('h3', {}, t('docente.configuracion', 'Configuración')),
      h('ul', {}, h('li', {}, `Transmisión ${c.transmision.relacion}:1`), h('li', {}, `Solar: ${c.solar.irradiancia} W/m², elevación ${c.solar.elevacionDeg}°, celda ${c.solar.temperaturaCeldaC} °C`),
        h('li', {}, `BMS: ${c.bms.vMinCelda}–${c.bms.vMaxCelda} V/celda · regeneración ${Math.round(c.bms.regen * 100)} %`), h('li', {}, `Carrocería: ${CONCEPTOS_CARROCERIA[c.carroceria.concepto]?.nombre} (${c.carroceria.color})`),
        h('li', {}, `Piezas montadas: ${e.montaje.piezas.filter((p) => p.estado === 'montada').length}/24 (${e.montaje.piezas.filter((p) => p.por === 'automatico').length} con «Ensamblar todo»)`)),
      h('h3', {}, t('docente.resultados', 'Última conducción')), u ? h('p', {}, `${u.distanciaM} m · ${u.velocidadMaxKmh} km/h máx · SoC final ${u.socFinalPct} % · recuperado ${u.porcentajeRecuperado ?? '—'} %${u.misionCompletada ? ' · ✓ recorrido completado' : ''}`) : h('p', {}, '—'),
      h('h3', {}, t('docente.evidencia', 'Evidencia por dimensión')),
      h('ul', {}, Object.entries(ev.dimensiones).map(([k, d]) => h('li', {}, `${k} · ${d.nombre}: ${d.puntaje === null ? d.nivel : `${d.puntaje} (${d.nivel})`}`))),
      h('p', {}, `${t('docente.experimentos', 'Experimentos')}: ${e.aprendizaje.experimentos.length} · ${t('docente.bitacora', 'Entradas de bitácora')}: ${e.aprendizaje.bitacora.length}`)] });
  }

  // ---------------------------------------------------------------- importación con vista previa (SUB-07.01–07.07)
  function importarArchivo(archivo) {
    if (ctx.soloLectura) { app.aviso(t('comun.solo_lectura', 'Solo lectura: no se modifica el trabajo.')); return; }
    if (!tamanoAceptable(archivo.size)) { app.aviso(t('importar.grande', `El archivo supera ${MAX_BYTES_ARCHIVO / 1024} KB o está vacío.`)); return; }
    const lector = new FileReader();
    lector.onload = () => {
      const r = analizarImportacion(String(lector.result));
      if (!r.ok) { abrirDialogo({ titulo: t('importar.error', 'No se puede importar'), contenido: h('ul', {}, r.errores.slice(0, 8).map((x) => h('li', {}, x))) }); return; }
      const s = r.resumen;
      abrirDialogo({ titulo: t('importar.vista', 'Vista previa de la importación'), contenido: [
        r.migrado ? h('p', {}, t('importar.migrado', 'Archivo de una versión anterior: se convirtió al formato actual (las piezas desprendidas se conservan).')) : null,
        h('ul', {}, h('li', {}, `Piezas montadas: ${s.piezasMontadas}/${s.totalPiezas} · desprendidas: ${s.piezasDesprendidas}`), h('li', {}, `Transmisión ${s.relacion}:1 · regeneración ${s.regenPct} % · carrocería ${s.concepto}`), h('li', {}, `Masa ${s.masaKg} kg · Cd·A ${s.cdA} m²`), h('li', {}, `Fases completadas: ${s.fasesCompletadas.join(', ') || '—'} · experimentos: ${s.experimentos} · bitácora: ${s.entradasBitacora}`)),
        h('p', {}, h('b', {}, t('importar.aviso', 'Esto reemplazará tu trabajo actual.')))],
        acciones: [[t('importar.reemplazar', 'Reemplazar mi trabajo'), async () => { app.aplicarEstado(r.estado); await ui.auto?.guardarAhora?.(true, 'importacion'); app.aviso(t('importar.ok', 'Trabajo importado.')); }, true], [t('comun.cancelar', 'Cancelar (no cambia nada)'), null]] });
    };
    lector.readAsText(archivo, 'UTF-8');
  }
  function descargar(nombre, contenido, tipo) { const a = h('a', { href: URL.createObjectURL(new Blob([contenido], { type: tipo })), download: nombre }); document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 300); }
  const exportarJsonUI = () => descargar(`carro-solar-${new Date().toISOString().slice(0, 10)}.json`, exportarJson(app.obtenerEstado(), { usuario: ctx.usuario.id }), 'application/json;charset=utf-8');
  const exportarCsvUI = () => descargar(`carro-solar-${new Date().toISOString().slice(0, 10)}.csv`, exportarCsv(app.obtenerEstado()), 'text/csv;charset=utf-8');

  // ---------------------------------------------------------------- experimentos (SUB-15.06–15.09, 17.03, 17.04, 17.08–17.10, 18.06–18.10, 21.03)
  function registrar(exp, { hipotesis = '' } = {}) {
    if (ctx.soloLectura) return exp;
    const lista = leerLista('experimentos'); lista.push(exp); escribirLista('experimentos', lista);
    if (hipotesis) agregarEntrada({ tipo: 'hipotesis', texto: hipotesis, temas: temaDe(exp.tipo), experimentoId: exp.id });
    const [kp, kr] = { 'velocidad-maxima': ['velocidadKmh', 'velocidadMaxKmh'], frenada: ['porcentaje', 'porcentajeRecuperado'], solar: ['potenciaW', 'potenciaW'] }[exp.tipo] ?? [];
    if (kp && contradice(exp.prediccion?.[kp], exp.resultado?.[kr])) agregarEntrada({ tipo: 'contradiccion', texto: `El resultado contradice la predicción: ${exp.resumen}`, temas: temaDe(exp.tipo), experimentoId: exp.id });
    telemetria.educativo('experimento', { tipo: exp.tipo, configuracion: exp.configuracion, prediccion: exp.prediccion, resultado: exp.resultado });
    ui.auto?.notificarCambio?.(); return exp;
  }
  const temaDe = (tipo) => ({ 'velocidad-maxima': ['transmision'], transmision: ['transmision'], frenada: ['energia', 'control'], solar: ['energia'] }[tipo] ?? ['energia']);
  const campoNum = (etq, id, valor, paso = 1) => h('label', { class: 'campo-carro' }, h('span', {}, etq), h('input', { type: 'number', id, value: valor, step: paso, required: true }));

  function abrirLaboratorio(pestana = 'prediccion') {
    const cfg = app.obtenerEstado().configuracion;
    const contenedor = h('div', {});
    const pestanas = [['prediccion', 'Predecir y conducir'], ['transmision', 'Transmisión'], ['solar', 'Solar'], ['frenado', 'Frenado'], ['energia', 'Energía']];
    const barra = h('div', { class: 'pestanas', role: 'tablist' }, pestanas.map(([id, rot]) => h('button', { type: 'button', role: 'tab', class: 'btn-storage', 'aria-selected': String(id === pestana), onclick: () => mostrar(id) }, rot)));
    function mostrar(id) {
      barra.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-selected', String(pestanas[i][0] === id)));
      limpiar(contenedor);
      if (id === 'prediccion') {
        const vTeo = velocidadTeoricaKmh(cfg.transmision.relacion);
        contenedor.append(
          h('p', {}, `Antes de conducir, predice la velocidad máxima que alcanzará el carro con la configuración actual (transmisión ${cfg.transmision.relacion}:1). La velocidad teórica de la fase M sin cargas es ${vTeo.toFixed(0)} km/h, pero en pista el arrastre, la rodadura y la potencia del motor la reducen.`),
          campoNum('Mi predicción (km/h)', 'pred-v', '', 1), h('label', { class: 'campo-carro' }, h('span', {}, 'Hipótesis: ¿por qué crees eso?'), h('textarea', { id: 'pred-h', rows: 2 })),
          h('button', { type: 'button', class: 'btn-primary', onclick: () => {
            const v = Number(document.getElementById('pred-v').value); const hip = document.getElementById('pred-h').value.trim();
            if (!Number.isFinite(v) || v <= 0) { app.aviso('Escribe una predicción numérica antes de probar.'); return; }
            const r = recorrido(cfg, { distanciaM: 450 });
            const exp = registrar(registrarExperimento({ tipo: 'velocidad-maxima', configuracion: cfg, prediccion: { velocidadKmh: v }, resultado: r, revision: ui.auto?.revision?.() }), { hipotesis: hip });
            limpiar(contenedor).append(h('p', {}, exp.resumen), h('p', {}, `Tiempo en 450 m: ${r.tiempoS} s · energía de tracción ${r.energiaTraccionWh} Wh · solar ${r.energiaSolarWh} Wh · recuperado ${r.porcentajeRecuperado ?? '—'} %`), h('p', { class: 'nota' }, 'Recorrido simulado con pasos fijos y la misma configuración: es repetible. Ahora pruébalo conduciendo en el campus.'));
          } }, 'Registrar predicción y ejecutar recorrido de 450 m'));
      } else if (id === 'transmision') {
        const f = crearVehiculo(cfg); const curva = curvaParVelocidad(f); const op = app.motorActual?.() ?? { motorRpm: 0, motorTorqueNm: 0 };
        const W = 420, H = 160, maxP = Math.max(...curva.map((p) => p.parNm));
        const xs = (rpm) => (rpm / f.maxRpm) * (W - 40) + 30, ys = (par) => H - 20 - (par / maxP) * (H - 40);
        const svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Curva par–velocidad del motor con el punto de operación actual" style="width:100%;max-width:${W}px;background:#0b1220"><polyline fill="none" stroke="#38bdf8" stroke-width="2" points="${curva.map((p) => `${xs(p.rpm)},${ys(p.parNm)}`).join(' ')}"/><circle cx="${xs(op.motorRpm)}" cy="${ys(Math.min(maxP, op.motorTorqueNm))}" r="5" fill="#facc15"/><text x="32" y="14" fill="#cbd5e1" font-size="11">Par (N·m)</text><text x="${W - 60}" y="${H - 4}" fill="#cbd5e1" font-size="11">rpm</text></svg>`;
        const tabla = h('table', { class: 'tabla-carro' });
        contenedor.append((() => { const d = h('div', {}); d.innerHTML = svg; return d; })(),
          h('p', {}, `Punto de operación actual (amarillo): ${op.motorRpm} rpm · ${op.motorTorqueNm} N·m. Por encima de la «rodilla» manda la potencia máxima (${f.maxMotorPower} W).`),
          h('p', {}, 'Compara relaciones en el MISMO recorrido de 300 m:'), campoNum('Relaciones (separadas por coma)', 'rel-lista', '3, 4.2, 6', 0.1),
          h('button', { type: 'button', class: 'btn-primary', onclick: () => {
            const rels = document.getElementById('rel-lista').value.split(',').map(Number).filter((x) => x >= 2 && x <= 8).slice(0, 6);
            const rs = compararRelaciones(rels, cfg);
            limpiar(tabla).append(h('tr', {}, ['G', 'v teórica', 'v máx real', 't 300 m', 'Wh tracción'].map((x) => h('th', {}, x))), rs.map((r) => h('tr', {}, h('td', {}, `${r.relacion}:1`), h('td', {}, `${velocidadTeoricaKmh(r.relacion).toFixed(0)} km/h`), h('td', {}, `${r.velocidadMaxKmh} km/h`), h('td', {}, `${r.tiempoS} s`), h('td', {}, r.energiaTraccionWh))));
            registrar({ ...registrarExperimento({ tipo: 'transmision', configuracion: cfg, prediccion: { comparacion: rels }, resultado: { filas: rs } }) });
          } }, 'Comparar'), tabla);
      } else if (id === 'solar') {
        const tabla = h('table', { class: 'tabla-carro' });
        contenedor.append(
          h('p', {}, 'La irradiancia DIRECTA llega del disco solar; la DIFUSA del cielo (aunque haya nubes); la REFLEJADA del suelo (albedo). El ángulo usado es la ELEVACIÓN del sol sobre el horizonte: en un panel horizontal la directa vale DNI·sen(elevación).'),
          h('p', {}, 'Temperatura: el silicio pierde ≈ 0,36 % de eficiencia por cada °C sobre 25 °C (coeficiente de las hojas de datos típicas). Por eso un panel caliente rinde menos al mediodía.'),
          campoNum('Predice la potencia a 30° de elevación (W)', 'pred-sol', '', 10),
          h('button', { type: 'button', class: 'btn-primary', onclick: () => {
            const p = Number(document.getElementById('pred-sol').value); if (!Number.isFinite(p) || p < 0) { app.aviso('Escribe tu predicción.'); return; }
            const rs = compararOrientacion([15, 30, 45, 60, 90], cfg); const med = rs.find((r) => r.elevacionDeg === 30).potenciaW;
            limpiar(tabla).append(h('tr', {}, h('th', {}, 'Elevación'), h('th', {}, 'Potencia')), rs.map((r) => h('tr', {}, h('td', {}, `${r.elevacionDeg}°`), h('td', {}, `${r.potenciaW} W`))));
            registrar(registrarExperimento({ tipo: 'solar', configuracion: cfg, prediccion: { potenciaW: p }, resultado: { potenciaW: med, tabla: rs } }));
            app.aviso(`Predicción ${p} W · medido ${med} W`);
          } }, 'Registrar predicción y comparar orientaciones'), tabla,
          h('p', { class: 'nota' }, 'Fuentes de coeficientes: docs/MODELO_FISICO.md (eficiencia de celda 23,8 %, MPPT 97 %, NOCT 45 °C, albedo 0,20).'));
      } else if (id === 'frenado') {
        const tabla = h('table', { class: 'tabla-carro' });
        contenedor.append(
          h('p', {}, '% recuperado = energía devuelta a la batería ÷ energía cinética que retiraron los frenos. Depende de la intensidad de frenado: una frenada suave se puede hacer casi toda con el motor; una de emergencia supera el par del motor y la fricción hace el resto. Por eso el objetivo de regeneración se fija según el escenario, no como un % universal.'),
          campoNum('Predice el % recuperado frenando suave desde 50 km/h con tu ajuste', 'pred-reg', '', 1),
          h('button', { type: 'button', class: 'btn-primary', onclick: () => {
            const p = Number(document.getElementById('pred-reg').value); if (!Number.isFinite(p)) { app.aviso('Escribe tu predicción.'); return; }
            const ajustes = [...new Set([0, cfg.bms.regen, 0.9])];
            const suave = compararFrenadas(ajustes, cfg, { freno: 0.15 }); const fuerte = compararFrenadas(ajustes, cfg, { freno: 1 });
            limpiar(tabla).append(h('tr', {}, ['Regeneración', 'Suave: % recuperado', 'Suave: Wh', 'Emergencia: % recuperado'].map((x) => h('th', {}, x))),
              suave.map((s, i) => h('tr', {}, h('td', {}, `${Math.round(s.regen * 100)} %`), h('td', {}, `${s.porcentajeRecuperado} %`), h('td', {}, s.regeneradaWh), h('td', {}, `${fuerte[i].porcentajeRecuperado} %`))));
            const mio = suave.find((s) => s.regen === cfg.bms.regen);
            registrar(registrarExperimento({ tipo: 'frenada', configuracion: cfg, prediccion: { porcentaje: p }, resultado: { porcentajeRecuperado: mio.porcentajeRecuperado, suave, fuerte } }));
          } }, 'Registrar predicción y comparar frenadas equivalentes'), tabla);
      } else {
        const e = app.motorActual?.()?.energia ?? {};
        const f = (x) => (Number.isFinite(x) ? x.toFixed(2) : '—');
        contenedor.append(h('p', {}, 'Energía ACUMULADA en esta sesión de conducción (Wh). La potencia instantánea (W) está en el panel de telemetría.'),
          h('table', { class: 'tabla-carro' }, [['Generación solar', e.solarWh], ['Tracción (consumo del motor)', e.traccionWh], ['   de ella, pérdidas de motor e inversor', e.perdidasMotorWh], ['Regenerada al frenar', e.regeneradaWh], ['Disipada por los frenos', e.frenadoDisipadoWh], ['Neto extraído de la batería', e.bateriaNetaWh]].map(([k, v]) => h('tr', {}, h('td', {}, k), h('td', {}, f(v))))),
          h('p', { class: 'nota' }, 'Balance: batería ≈ tracción − solar − regenerada. Parámetros didácticos: no son configuraciones utilizables en hardware real (umbrales y corrientes deben tomarse de la hoja de datos del fabricante).'));
      }
    }
    abrirDialogo({ titulo: 'Laboratorio de experimentos', contenido: [h('p', { class: 'nota' }, ctx.soloLectura ? 'Solo lectura: los experimentos se calculan pero no se guardan.' : 'Cada experimento guarda configuración, predicción y resultado como evidencia.'), barra, contenedor], ancho: 820 });
    mostrar(pestana);
  }

  // ---------------------------------------------------------------- bitácora y lecciones (SUB-22.01–22.10)
  function agregarEntrada(datos) {
    if (ctx.soloLectura) return null;
    const r = crearEntrada({ ...datos, revision: ui.auto?.revision?.() ?? null, configuracion: datos.configuracion ?? app.obtenerEstado().configuracion });
    if (!r.ok) { app.aviso(r.error); return null; }
    const l = leerLista('bitacora'); l.push(r.entrada); escribirLista('bitacora', l); ui.auto?.notificarCambio?.();
    if (datos.tipo === 'explicacion') telemetria.educativo('explicacion', { fase: datos.fase ?? null });
    return r.entrada;
  }
  async function abrirBitacora() {
    let revisiones = { revisiones: {}, usos: {} }; let grupo = [];
    if (!ctx.sinServidor && !(ctx.soloLectura && !ctx.alumnoConsultado)) { try { revisiones = await puerto().revisionesLecciones(ctx.alumnoConsultado?.id); } catch { /* sin datos */ } if (ctx.usuario.rol === 'alumno') { try { grupo = (await puerto().leccionesGrupo()).lecciones ?? []; } catch { /* sin grupo */ } } }
    const cont = h('div', {}); let filtro = { tema: '', texto: '' };
    const pintar = () => {
      const entradas = buscar(leerLista('bitacora'), filtro); const lecciones = cargarLecciones(almacen());
      limpiar(cont).append(
        ctx.soloLectura ? null : h('details', {}, h('summary', {}, 'Nueva entrada'),
          h('select', { id: 'bit-tipo' }, Object.entries(TIPOS_ENTRADA).map(([k, v]) => h('option', { value: k }, v))),
          h('select', { id: 'bit-tema', multiple: true, 'aria-label': 'Temas' }, TEMAS.map((x) => h('option', { value: x }, x))),
          h('textarea', { id: 'bit-texto', rows: 2, placeholder: 'Qué decidiste, qué esperas o qué observaste (queda vinculado a tu configuración actual)' }),
          h('button', { type: 'button', class: 'btn-primary', onclick: () => { const temas = [...document.getElementById('bit-tema').selectedOptions].map((o) => o.value); if (agregarEntrada({ tipo: document.getElementById('bit-tipo').value, texto: document.getElementById('bit-texto').value, temas })) pintar(); } }, 'Guardar entrada')),
        h('div', { class: 'fila' }, h('select', { 'aria-label': 'Filtrar por tema', onchange: (e) => { filtro.tema = e.target.value; pintar(); } }, h('option', { value: '' }, 'Todos los temas'), TEMAS.map((x) => h('option', { value: x, selected: filtro.tema === x }, x))),
          h('input', { type: 'search', placeholder: 'Buscar', value: filtro.texto, oninput: (e) => { filtro.texto = e.target.value; pintar(); } })),
        entradas.length ? h('ul', { class: 'lista-bitacora' }, entradas.map((e) => h('li', {}, h('b', {}, `${TIPOS_ENTRADA[e.tipo]} `), `· ${fecha(e.ts)}${e.revision ? ` · config. rev. ${e.revision}` : ''}${e.temas?.length ? ` · ${e.temas.join(', ')}` : ''}`, h('br'), e.texto,
          e.configuracion ? h('small', {}, ` (G ${e.configuracion.transmision?.relacion}:1, regen ${Math.round((e.configuracion.bms?.regen ?? 0) * 100)} %)`) : null,
          ctx.soloLectura ? null : h('button', { type: 'button', class: 'btn-storage', onclick: () => formLeccion({ evidencia: [e.id] }) }, 'Convertir en lección')))) : h('p', {}, 'Sin entradas.'),
        h('h3', {}, 'Lecciones aprendidas'),
        lecciones.length ? lecciones.map((l) => { const v = versionActual(l); const est = estadoLeccion(revisiones.revisiones, l.id); const rv = revisiones.revisiones?.[l.id];
          return h('div', { class: 'tarjeta-leccion', dataset: { estado: est } }, h('b', {}, v.problema), ` · ${ESTADOS_LECCION[est]} · v${l.versiones.length}${revisiones.usos?.[l.id] ? ` · útil para ${revisiones.usos[l.id]}` : ''}`,
            h('p', {}, `Decisión: ${v.decision}`), h('p', {}, `Conclusión: ${v.conclusion}`), h('p', {}, h('small', {}, `Vale cuando: ${v.aplicabilidad}`)), rv?.comentario ? h('p', {}, `Docente: ${rv.comentario}`) : null,
            ctx.soloLectura && ctx.alumnoConsultado ? h('div', { class: 'fila' }, ...['revisada', 'corregir', 'aprobada'].map((estado) => h('button', { type: 'button', class: 'btn-storage', onclick: async () => { const com = prompt('Comentario para el alumno (opcional)') ?? ''; try { await puerto().revisarLeccion(ctx.alumnoConsultado.id, { leccion_id: l.id, estado, comentario: com, version: l.versiones.length }); revisiones = await puerto().revisionesLecciones(ctx.alumnoConsultado.id); pintar(); } catch (err) { app.aviso(err.message); } } }, ESTADOS_LECCION[estado])))
              : ctx.soloLectura ? null : h('button', { type: 'button', class: 'btn-storage', onclick: () => formLeccion({ leccion: l }) }, 'Corregir (nueva versión)'),
            l.versiones.length > 1 ? h('details', {}, h('summary', {}, 'Versiones anteriores'), l.versiones.slice(0, -1).map((x) => h('p', {}, h('small', {}, `v${x.n}: ${x.conclusion}`)))) : null); }) : h('p', {}, 'Aún no hay lecciones.'),
        grupo.length ? [h('h3', {}, 'Lecciones aprobadas de tu grupo'), grupo.map((l) => h('div', { class: 'tarjeta-leccion' }, h('b', {}, l.version?.problema ?? ''), ` · ${l.autor} · útil para ${l.usos}`, h('p', {}, l.version?.conclusion ?? ''),
          h('button', { type: 'button', class: 'btn-storage', onclick: async () => { try { const r = await puerto().registrarUsoLeccion(l.autor_id, l.id); l.usos = r.usos; pintar(); } catch (e) { app.aviso(e.message); } } }, 'Me sirvió')))] : null);
    };
    function formLeccion({ evidencia = [], leccion = null }) {
      const previa = leccion ? versionActual(leccion) : {}; const datos = { problema: previa.problema ?? '', decision: previa.decision ?? '', conclusion: previa.conclusion ?? '', aplicabilidad: previa.aplicabilidad ?? '', evidencia: previa.evidencia ?? evidencia, etiquetas: (leccion?.etiquetas ?? []).join(', ') };
      abrirDialogo({ titulo: leccion ? 'Corregir lección (nueva versión)' : 'Nueva lección aprendida', contenido: [...CAMPOS_LECCION.map(([k, rot]) => h('label', { class: 'campo-carro' }, h('span', {}, rot), h('textarea', { rows: 2, oninput: (e) => { datos[k] = e.target.value; } }, datos[k]))),
        h('label', { class: 'campo-carro' }, h('span', {}, 'Temas (energía, transmisión, aerodinámica, control…)'), h('input', { type: 'text', value: datos.etiquetas, oninput: (e) => { datos.etiquetas = e.target.value; } }))],
        acciones: [['Guardar', () => { const r = leccion ? corregirLeccion(leccion, datos, { revision: ui.auto?.revision?.() }) : crearLeccion(datos, { revision: ui.auto?.revision?.() }); if (!r.ok) { app.aviso(r.errores.join(' ')); return false; } upsertLeccion(almacen(), r.leccion); telemetria.educativo('leccion', { id: r.leccion.id }); ui.auto?.notificarCambio?.(); pintar(); }, true], ['Cancelar', null]] });
    }
    abrirDialogo({ titulo: 'Bitácora de decisiones', contenido: cont, ancho: 820 }); pintar();
  }

  // ---------------------------------------------------------------- entrega (SUB-10.01–10.10)
  let clave = nuevaClave();
  async function abrirEntrega() {
    if (ctx.sinServidor) { app.aviso('Sin servidor no se puede entregar.'); return; }
    const cont = h('div', {});
    const pintar = async () => {
      let estado, entregas;
      try { [estado, entregas] = await Promise.all([puerto().estadoProyecto(ctx.alumnoConsultado?.id), puerto().listarEntregas(ctx.alumnoConsultado?.id).then((r) => r.entregas ?? [])]); }
      catch (e) { limpiar(cont).append(h('p', {}, e.message)); return; }
      const exps = leerLista('experimentos'); const disponibles = resultadosDisponibles({ experimentos: exps }); const sel = new Set(); const resp = {};
      const errores = h('ul', { role: 'alert' });
      const btn = h('button', { type: 'button', class: 'btn-primary', id: 'btn-entregar' }, 'Entregar');
      btn.addEventListener('click', async () => {
        if (btn.disabled) return; btn.disabled = true; limpiar(errores);
        try {
          const g = await ui.auto.guardarAhora(true, 'entrega');
          if (!g?.ok) { errores.append(h('li', {}, 'No se pudo confirmar el guardado: la entrega NO se envió.')); return; }
          const p = prepararEntrega({ clave, revision: g.revision ?? ui.auto.revision(), seleccion: [...sel], disponibles, predicciones: prediccionesDisponibles(exps), respuestas: resp });
          if (!p.ok) { p.errores.forEach((x) => errores.append(h('li', {}, x))); return; }
          const r = await puerto().entregar(p.cuerpo); clave = nuevaClave();
          telemetria.educativo('entrega', { numero: r.entrega.numero }); app.aviso(`Entrega ${r.entrega.numero} enviada el ${fecha(r.entrega.ts_entrega)}.`); await pintar();
        } catch (e) { errores.append(h('li', {}, e.message)); } finally { btn.disabled = false; }
      });
      limpiar(cont).append(
        h('p', {}, h('b', {}, 'Estado: '), ESTADOS_ENTREGA[estado.estado] ?? estado.estado),
        h('p', { class: 'nota' }, 'Política: una entrega por vez. Si el docente la devuelve, puedes entregar una nueva versión; las anteriores se conservan.'),
        !ctx.soloLectura && puedeEntregar(entregas) ? h('div', {},
          h('fieldset', {}, h('legend', {}, 'Experimentos que adjuntas (con su configuración)'), disponibles.length ? disponibles.map((r) => h('label', { class: 'opcion' }, h('input', { type: 'checkbox', onchange: (e) => (e.target.checked ? sel.add(r.id) : sel.delete(r.id)) }), ` ${fecha(r.ts)} · ${r.escenarioId}: ${r.dictamen}`)) : h('p', {}, 'Haz al menos un experimento en el Laboratorio.')),
          PREGUNTAS_ENTREGA.map((q) => h('label', { class: 'campo-carro' }, h('span', {}, q.pregunta), h('textarea', { rows: 3, placeholder: `Mínimo ${MIN_RESPUESTA} caracteres`, oninput: (e) => { resp[q.id] = e.target.value; } }))),
          errores, btn) : null,
        h('h3', {}, 'Entregas'),
        entregas.length ? [...entregas].reverse().map((e) => h('div', { class: 'tarjeta-leccion' }, h('b', {}, `Entrega ${e.numero} · ${ESTADOS_ENTREGA[e.estado]}`), ` · ${fecha(e.ts_entrega)} · versión ${e.revision}`,
          h('ul', {}, e.resultados.map((r) => h('li', {}, `${r.escenarioId}: ${r.dictamen}${r.detalle?.configuracion ? ` (G ${r.detalle.configuracion.transmision?.relacion}:1)` : ''}`))),
          e.comentarios.map((c) => h('p', { class: 'comentario' }, `${c.autor ?? c.autor_id} (${fecha(c.ts)}): ${c.texto}`)),
          e.calificacion ? h('p', {}, `Calificación: ${e.calificacion.nivel}`) : null,
          ctx.soloLectura && ctx.alumnoConsultado ? panelRevision(e, pintar) : null)) : h('p', {}, 'Todavía no hay entregas.'));
    };
    abrirDialogo({ titulo: ctx.soloLectura ? `Entregas de ${ctx.alumnoConsultado?.nombre ?? ''}` : 'Entrega del proyecto', contenido: cont, ancho: 780 }); await pintar();
  }
  function panelRevision(e, repintar) {
    const texto = h('textarea', { rows: 2, placeholder: 'Comentario para el alumno', 'aria-label': 'Comentario' });
    const nivel = h('select', { 'aria-label': 'Nivel' }, ['', 'Experto (4)', 'Autónomo (3)', 'Básico (2)', 'Inicial (1)'].map((n) => h('option', { value: n }, n || 'Nivel…')));
    const enviar = async (accion) => { try { await puerto().revisarEntrega(e.entrega_id, ctx.alumnoConsultado.id, { accion, comentario: texto.value.trim() || undefined, nivel: nivel.value, rubrica: { id: 'rubrica-carro-solar', version: '2.0.0' } }); await repintar(); } catch (err) { app.aviso(err.message); } };
    return h('div', { class: 'fila' }, h('button', { type: 'button', class: 'btn-storage', onclick: async () => { const r = await puerto().disenoEntregado(e.entrega_id, ctx.alumnoConsultado.id); const v = validarEstado(r.snapshot); if (v.ok) app.aplicarEstado(v.estado); } }, 'Ver versión entregada'), texto,
      h('button', { type: 'button', class: 'btn-storage', onclick: () => enviar('comentar') }, 'Comentar'), e.estado === 'entregado' ? h('button', { type: 'button', class: 'btn-storage', onclick: () => enviar('devolver') }, 'Devolver') : null, nivel, h('button', { type: 'button', class: 'btn-primary', onclick: () => enviar('calificar') }, 'Calificar'));
  }

  // ---------------------------------------------------------------- reto y ruta (SUB-20.01–20.09)
  function abrirReto() {
    const pref = almacenDispositivo().getItem('ruta') ?? 'introductoria'; const modo = almacenDispositivo().getItem('modo') ?? 'reto'; const j = justificacionRequisitos();
    abrirDialogo({ titulo: RETO.titulo, ancho: 820, contenido: [h('p', {}, RETO.enunciado), h('ul', {}, RETO.restricciones.map((r) => h('li', {}, r))),
      h('details', {}, h('summary', {}, '¿Por qué 250 N·m y 70 km/h?'), h('p', {}, `Arrancar en 5 % de pendiente con 300 kg exige ≈ ${j.fuerzaN} N en el suelo, es decir ≈ ${j.parMinimoNm} N·m en una rueda de 0,28 m; con margen para agarre parcial y aceleración ≈ ${j.parConMargenNm} N·m. 70 km/h es la velocidad de crucero que permite completar el recorrido en el tiempo de la actividad.`)),
      h('h3', {}, 'Ruta'), h('div', { class: 'fila' }, Object.entries(RUTAS).map(([k, r]) => h('label', { class: 'opcion' }, h('input', { type: 'radio', name: 'ruta', checked: pref === k, onchange: () => almacenDispositivo().setItem('ruta', k) }), ` ${r.nombre}: ${r.descripcion}`))),
      h('h3', {}, 'Modo'), h('div', { class: 'fila' }, Object.entries(MODOS).map(([k, m]) => h('label', { class: 'opcion' }, h('input', { type: 'radio', name: 'modo', checked: modo === k, onchange: () => { almacenDispositivo().setItem('modo', k); app.aviso(m.rotulo); } }), ` ${m.rotulo}`))),
      h('h3', {}, 'Antes de cada fase'), h('table', { class: 'tabla-carro' }, h('tr', {}, h('th', {}, 'Fase'), h('th', {}, 'Conocimientos previos'), h('th', {}, 'Lección'), h('th', {}, 'Experimento')), Object.entries(ACTIVIDADES).map(([f, a]) => h('tr', {}, h('td', {}, f), h('td', {}, a.previos.join('; ')), h('td', {}, (a.lecciones ?? [a.leccion]).join(', ')), h('td', {}, a.experimento)))),
      h('h3', {}, 'Transferencia (ruta avanzada)'), h('ul', {}, TRANSFERENCIA.map((x) => h('li', {}, x.pregunta))),
      h('h3', {}, 'Daños: física y reglas del juego'), h('ul', {}, CONSECUENCIAS.map((c) => h('li', {}, `${c.efecto} — `, h('i', {}, c.tipo))))] });
  }

  const enModoExploracion = () => (almacenDispositivo().getItem('modo') ?? 'reto') === 'exploracion';
  /** Avance de lecciones y respuesta del cuestionario en el servidor, por proyecto (SUB-05.03, 05.04). */
  async function registrarLeccion(leccion, indice) {
    if (ctx.soloLectura || ctx.sinServidor) return;
    try { await puerto().guardarAvance({ leccion, respuestas: { [leccion]: indice } }); telemetria.educativo('cuestionario_respuesta', { leccion, indice }); } catch { /* el cuestionario también viaja dentro del estado guardado */ }
  }
  return { ui, telemetria, registrarLeccion, cargarInicial, iniciarGuardado, importarArchivo, exportarJsonUI, exportarCsvUI, abrirLaboratorio, abrirBitacora, abrirEntrega, abrirReto, agregarEntrada, enModoExploracion, notificarCambio: () => ui.auto?.notificarCambio?.() };
}
