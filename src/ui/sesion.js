// Inicio de sesión de DEMOSTRACIÓN: el servidor solo acepta cuentas de data/db/usuarios.json (SUB-03.01, 03.05).
const CUENTAS = [
  ['alumno-demo', 'Alumno de demostración', 'alumno · grupo A'], ['alumna-2', 'Alumna 2', 'alumno · grupo A'], ['alumno-b1', 'Alumno del grupo B', 'alumno · grupo B'],
  ['docente-demo', 'Docente de demostración', 'docente · grupo A (solo lectura)'], ['docente-b', 'Docente del grupo B', 'docente · grupo B'], ['admin-demo', 'Administración', 'administración (solo lectura)']
];
const lista = document.getElementById('cuentas');
const msg = document.getElementById('mensaje');
const ventana = new URLSearchParams(location.search).get('ventana') === '1';
for (const [id, nombre, rol] of CUENTAS) {
  const li = document.createElement('li'); const b = document.createElement('button'); b.type = 'button';
  b.textContent = `${nombre} — ${rol}`;
  b.addEventListener('click', async () => {
    msg.textContent = 'Entrando…';
    try {
      const r = await fetch('api/sesion', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario_id: id }) });
      if (!r.ok) throw new Error((await r.json()).mensaje ?? r.status);
      if (ventana) { msg.textContent = 'Sesión iniciada. Vuelve a la pestaña del carro y pulsa «Reintentar».'; return; }
      location.href = 'catalogo.html';
    } catch (e) { msg.textContent = `No se pudo entrar: ${e.message}`; }
  });
  li.append(b); lista.append(li);
}
