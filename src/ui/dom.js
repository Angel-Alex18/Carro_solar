// Utilidades de interfaz sin dependencias: creación de nodos y diálogos accesibles (SUB-23.01, 23.02).
export function h(tag, attrs = {}, ...hijos) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs ?? {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k === 'style' && typeof v === 'string') el.style.cssText = v;
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, String(v));
  }
  for (const c of hijos.flat(Infinity)) if (c !== null && c !== undefined && c !== false) el.append(c instanceof Node ? c : String(c));
  return el;
}
export const limpiar = (el) => { el.replaceChildren(); return el; };

let pila = [];
/**
 * Diálogo modal accesible: role="dialog", foco inicial dentro, Tab atrapado, Esc cierra, el foco vuelve al botón que lo abrió.
 * Mientras hay un diálogo abierto la conducción se pausa (app.js consulta hayDialogoAbierto()) (SUB-13.04).
 */
export function abrirDialogo({ titulo, contenido, acciones = [], ancho = 720, alCerrar = null }) {
  const previo = document.activeElement;
  const idTitulo = `dlg-${Math.random().toString(36).slice(2, 8)}`;
  const cerrar = () => { capa.remove(); pila = pila.filter((x) => x !== capa); document.removeEventListener('keydown', teclas, true); try { previo?.focus?.(); } catch { /* sin foco */ } alCerrar?.(); };
  const botonCerrar = h('button', { type: 'button', class: 'close-x', 'aria-label': 'Cerrar', onclick: cerrar }, '×');
  const tarjeta = h('div', { class: 'steam-modal-card carro-dialogo', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': idTitulo, style: `max-width:${ancho}px` },
    h('div', { class: 'modal-header' }, h('h2', { id: idTitulo }, titulo), botonCerrar),
    h('div', { class: 'dialogo-cuerpo' }, contenido),
    acciones.length ? h('div', { class: 'modal-footer' }, acciones.map(([texto, fn, primario]) => h('button', { type: 'button', class: primario ? 'btn-primary' : 'btn-storage', onclick: async () => { const r = await fn?.(); if (r !== false) cerrar(); } }, texto))) : null);
  const capa = h('div', { class: 'steam-overlay carro-capa' }, tarjeta);
  function teclas(e) {
    if (pila.at(-1) !== capa) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cerrar(); return; }
    if (e.key === 'Tab') {
      const focos = [...tarjeta.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter((x) => !x.disabled && x.offsetParent !== null);
      if (!focos.length) return;
      const [primero, ultimo] = [focos[0], focos.at(-1)];
      if (e.shiftKey && document.activeElement === primero) { e.preventDefault(); ultimo.focus(); }
      else if (!e.shiftKey && document.activeElement === ultimo) { e.preventDefault(); primero.focus(); }
    }
  }
  document.addEventListener('keydown', teclas, true);
  document.body.append(capa); pila.push(capa);
  (tarjeta.querySelector('input, select, textarea, .btn-primary') ?? botonCerrar).focus();
  return { cerrar, tarjeta };
}
export const hayDialogoAbierto = () => pila.length > 0 || Boolean(document.getElementById('steam-modal-overlay'));

/** ¿El foco está en un campo donde se escribe? Los atajos no deben activarse ahí (SUB-13.03). */
export function escribiendo(el = document.activeElement) {
  if (!el) return false;
  const tag = el.tagName;
  return el.isContentEditable || tag === 'TEXTAREA' || tag === 'SELECT' || (tag === 'INPUT' && !['button', 'checkbox', 'radio', 'range', 'color', 'submit'].includes(el.type));
}
