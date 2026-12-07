// Catálogo de la DEMOSTRACIÓN: Comenzar / Continuar / Ver entrega según el estado del proyecto (SUB-02.01, 02.02, 03.07),
// y para docentes la lista de alumnos de sus grupos (SUB-08.03, 09.01).
const TEXTO = { sin_iniciar: 'Sin iniciar', en_curso: 'En curso', entregado: 'Entregado', devuelto: 'Devuelto para corregir', calificado: 'Calificado' };
const $ = (id) => document.getElementById(id);
async function pedir(url, opciones = {}) {
  const r = await fetch(url, { credentials: 'same-origin', ...opciones });
  if (r.status === 401) { location.href = 'sesion.html'; throw new Error('sin sesión'); }
  const j = await r.json(); if (!r.ok) throw new Error(j.mensaje ?? r.status); return j;
}
const enlace = (texto, href, secundario = false) => { const a = document.createElement('a'); a.href = href; a.textContent = texto; a.className = `boton${secundario ? ' secundario' : ''}`; return a; };

try {
  const ctx = await pedir('api/contexto?proyecto=carro-solar');
  $('usuario').textContent = `${ctx.usuario.nombre} · ${ctx.usuario.rol}`;
  if (ctx.usuario.rol === 'alumno') {
    const est = await pedir('api/estado-proyecto');
    $('estado-proyecto').textContent = `Estado: ${TEXTO[est.estado] ?? est.estado}${est.revision ? ` · versión ${est.revision}` : ''}${est.entrega ? ` · entrega ${est.entrega.numero}` : ''}`;
    $('acciones').append(enlace(est.estado === 'sin_iniciar' ? 'Comenzar' : 'Continuar', 'index.html'));
    if (est.entrega) $('acciones').append(enlace('Ver entrega', 'index.html#entrega', true));
  } else {
    $('estado-proyecto').textContent = 'Vista docente: abre el trabajo de un alumno en solo lectura.';
    $('docente').hidden = false;
    const { alumnos } = await pedir('api/alumnos');
    for (const a of alumnos) {
      const tr = document.createElement('tr');
      for (const v of [a.nombre, a.grupo ?? '—', TEXTO[a.estado] ?? a.estado]) { const td = document.createElement('td'); td.textContent = v; tr.append(td); }
      const td = document.createElement('td'); td.append(enlace('Abrir (solo lectura)', `index.html?alumno=${encodeURIComponent(a.id)}`, true)); tr.append(td);
      $('alumnos').append(tr);
    }
    if (!alumnos.length) $('alumnos').innerHTML = '<tr><td colspan="4">No hay alumnos en tus grupos.</td></tr>';
  }
} catch (e) { $('estado-proyecto').textContent = `No se pudo cargar: ${e.message}`; }

$('salir').addEventListener('click', async () => { try { await fetch('api/sesion', { method: 'DELETE', credentials: 'same-origin' }); } finally { location.href = 'sesion.html'; } });
