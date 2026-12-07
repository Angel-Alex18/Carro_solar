// Lecciones aprendidas (área 22 del carro: SUB-22.05–22.10). Lógica pura, sin DOM.
//  - Una lección nace de una o más entradas de la bitácora (SUB-22.05).
//  - Campos obligatorios: problema, decisión, evidencia, conclusión y aplicabilidad (SUB-22.05, 22.06).
//  - Corregir crea una versión nueva y conserva las anteriores (SUB-22.10).
//  - La revisión del docente y los usos por otros estudiantes viven en el servidor (SUB-22.07, 22.09).
export const CLAVE_LECCIONES = 'lecciones';
export const CAMPOS_LECCION = Object.freeze([
  ['problema', '¿Qué problema encontraste?'],
  ['decision', '¿Qué decidiste hacer?'],
  ['conclusion', '¿Qué concluyes?'],
  ['aplicabilidad', '¿En qué condiciones vale y cuáles son sus límites?']
]);
export const MIN_CAMPO = 10;
export const ESTADOS_LECCION = Object.freeze({ borrador: 'Borrador', revisada: 'Revisada (con comentarios)', aprobada: 'Aprobada', corregir: 'Pide corrección' });

const texto = (v, max = 600) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

export function validarLeccion(datos) {
  const errores = [];
  for (const [k, rotulo] of CAMPOS_LECCION) if (texto(datos?.[k]).length < MIN_CAMPO) errores.push(`Completa «${rotulo}» (mínimo ${MIN_CAMPO} caracteres).`);
  if (!Array.isArray(datos?.evidencia) || !datos.evidencia.length) errores.push('Enlaza al menos una evidencia de tu bitácora.');
  return errores;
}

/** Crea una lección nueva (versión 1). */
export function crearLeccion(datos, { ahora = Date.now(), revision = null } = {}) {
  const errores = validarLeccion(datos);
  if (errores.length) return { ok: false, errores };
  const v = versionDesde(datos, ahora, revision, 1);
  return { ok: true, leccion: { id: `lec-${ahora.toString(36)}-${Math.random().toString(36).slice(2, 6)}`, creada: new Date(ahora).toISOString(), etiquetas: etiquetas(datos), versiones: [v] } };
}
function versionDesde(d, ahora, revision, n) {
  return { n, ts: new Date(ahora).toISOString(), revision_diseno: revision, problema: texto(d.problema), decision: texto(d.decision), conclusion: texto(d.conclusion), aplicabilidad: texto(d.aplicabilidad), evidencia: [...new Set(d.evidencia.map(String))].slice(0, 20) };
}
const etiquetas = (d) => [...new Set((Array.isArray(d.etiquetas) ? d.etiquetas : String(d.etiquetas ?? '').split(',')).map((x) => texto(x, 30).toLowerCase()).filter(Boolean))].slice(0, 8);

/** Corrige una lección: agrega una versión; nunca borra las anteriores (SUB-22.10). */
export function corregirLeccion(leccion, datos, { ahora = Date.now(), revision = null } = {}) {
  const errores = validarLeccion(datos);
  if (errores.length) return { ok: false, errores };
  return { ok: true, leccion: { ...leccion, etiquetas: datos.etiquetas !== undefined ? etiquetas(datos) : leccion.etiquetas, versiones: [...leccion.versiones, versionDesde(datos, ahora, revision, leccion.versiones.length + 1)] } };
}
export const versionActual = (l) => l.versiones.at(-1);

/** Búsqueda por texto o etiqueta (SUB-22.08). */
export function buscarLecciones(lista, consulta = '', etiqueta = '') {
  const q = texto(consulta).toLowerCase(); const e = texto(etiqueta).toLowerCase();
  return lista.filter((l) => {
    if (e && !l.etiquetas?.includes(e)) return false;
    if (!q) return true;
    const v = versionActual(l);
    return [v.problema, v.decision, v.conclusion, v.aplicabilidad, ...(l.etiquetas ?? [])].join(' ').toLowerCase().includes(q);
  });
}

export function cargarLecciones(almacen) {
  try { const l = JSON.parse(almacen?.getItem(CLAVE_LECCIONES) ?? '[]'); return Array.isArray(l) ? l.filter((x) => x?.id && Array.isArray(x.versiones) && x.versiones.length) : []; } catch { return []; }
}
export function guardarLecciones(almacen, lista) { try { almacen?.setItem(CLAVE_LECCIONES, JSON.stringify(lista.slice(-100))); return true; } catch { return false; } }
export function upsertLeccion(almacen, leccion) {
  const lista = cargarLecciones(almacen); const i = lista.findIndex((x) => x.id === leccion.id);
  if (i >= 0) lista[i] = leccion; else lista.push(leccion);
  return guardarLecciones(almacen, lista) ? lista : null;
}
/** Estado de revisión de una lección según el registro del docente (vive en el servidor). */
export const estadoLeccion = (revisiones, id) => revisiones?.[id]?.estado ?? 'borrador';
