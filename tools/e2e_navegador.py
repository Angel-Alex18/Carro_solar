"""Recorrido real en navegador (SUB-24.07): sesión → catálogo → lecciones → montaje → bitácora/laboratorio → fase M → conducción → recarga → vista docente.
Uso: npm run demo (otra terminal) y luego npm run e2e. Variables: CARRO_URL, CARRO_CAPTURAS, CHROME (ruta a Chrome si no se usa el Chromium de Playwright)."""
import json, sys, time
from playwright.sync_api import sync_playwright
import os
BASE = os.environ.get("CARRO_URL", "http://localhost:3300/")
CAPTURAS = os.environ.get("CARRO_CAPTURAS", "capturas-e2e")
os.makedirs(CAPTURAS, exist_ok=True)
resultados = []
def ok(nombre, cond, detalle=""):
    resultados.append((nombre, bool(cond), detalle)); print(("PASA " if cond else "FALLA"), nombre, detalle, flush=True)

with sync_playwright() as p:
    nav = p.chromium.launch(**({"executable_path": os.environ["CHROME"]} if os.environ.get("CHROME") else {}), args=["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--no-sandbox"])
    def nueva():
        c = nav.new_context(viewport={"width": 1400, "height": 860}, bypass_csp=True)
        pg = c.new_page(); errores = []
        pg.on("console", lambda m: errores.append(m.text) if m.type == "error" else None)
        pg.on("pageerror", lambda e: errores.append("PAGEERROR " + str(e)))
        pg.on("response", lambda r: errores.append(f"HTTP {r.status} {r.url}") if r.status >= 400 else None)
        return c, pg, errores
    def esperar_carga(pg):
        pg.wait_for_selector("#app-loading-screen", state="detached", timeout=120000)
        pg.wait_for_timeout(800)

    # ---- alumno: sesión → catálogo → proyecto
    c, pg, err = nueva()
    pg.goto(BASE + "sesion.html"); pg.get_by_text("Alumno de demostración").click()
    pg.wait_for_url("**/catalogo.html"); pg.wait_for_selector("#acciones a")
    ok("catálogo muestra acción", pg.inner_text("#acciones") in ("Comenzar", "Continuar"), pg.inner_text("#estado-proyecto"))
    pg.click("#acciones a"); esperar_carga(pg)
    ok("rol desde servidor (sin botón de cambio)", "Alumno" in pg.inner_text("#btn-toggle-role") and pg.eval_on_selector("#btn-toggle-role", "e => e.tagName") == "SPAN", pg.inner_text("#btn-toggle-role"))
    ok("navegación de sesión", pg.locator(".carro-nav-sesion a").count() >= 2)
    # lecciones: respuesta incorrecta → retroalimentación conceptual (SUB-20.08)
    pg.click("#btn-curriculum"); pg.wait_for_selector(".quiz-opt-btn")
    btn = pg.locator(".quiz-opt-btn").first; correcta = btn.get_attribute("data-ans"); mod = btn.get_attribute("data-mod")
    pg.locator(f'.quiz-opt-btn[data-mod="{mod}"]:not([data-idx="{correcta}"])').first.click()
    ok("retroalimentación conceptual", "Concepto clave" in pg.inner_text(f"#quiz-fb-{mod}"), pg.inner_text(f"#quiz-fb-{mod}")[:80])
    pg.click("#modal-close-btn")
    pg.keyboard.press("m"); pg.wait_for_timeout(2600)
    ok("montaje completo 24/24", pg.inner_text("#contador-piezas").startswith("24"), pg.inner_text("#contador-piezas"))
    pg.wait_for_timeout(3500)
    est = pg.inner_text("#autosave-text"); ok("guardado en servidor", "rev" in est, est)
    pg.screenshot(path=f"{CAPTURAS}/01-alumno-montado.png")
    # pestaña perdida suelta teclas; atajos no se disparan escribiendo
    pg.click("#btn-bitacora"); pg.wait_for_selector(".carro-dialogo")
    ok("diálogo bitácora abierto", pg.locator(".carro-dialogo").count() == 1)
    pg.click(".carro-dialogo summary")
    ta = pg.locator("#bit-texto")
    ta.click(); pg.keyboard.type("Quitar rueda q r e m")
    ok("escribir no dispara atajos", pg.inner_text("#contador-piezas").startswith("24"))
    pg.keyboard.press("Escape"); pg.wait_for_timeout(300)
    ok("Esc cierra diálogo", pg.locator(".carro-dialogo").count() == 0)
    pg.click("#btn-laboratorio"); pg.wait_for_selector(".carro-dialogo")
    pg.screenshot(path=f"{CAPTURAS}/02-laboratorio.png")
    ok("laboratorio con pestañas", pg.locator(".carro-dialogo .pestanas button").count() >= 4)
    pg.keyboard.press("Escape")
    # quitar pieza y deshacer
    pg.keyboard.press("q"); pg.wait_for_timeout(400)
    tras_q = pg.inner_text("#contador-piezas")
    pg.keyboard.press("Control+z"); pg.wait_for_timeout(500)
    ok("deshacer restaura la pieza", tras_q.startswith("23") and pg.inner_text("#contador-piezas").startswith("24"), f"{tras_q} → {pg.inner_text('#contador-piezas')}")
    # fase M exige explicación
    pg.click("#pill-M"); pg.wait_for_selector("#steam-modal-overlay")
    pg.click("#btn-valida-math"); pg.wait_for_timeout(300)
    ok("fase M no se completa sin explicación", pg.locator("#steam-modal-overlay").count() == 1 and "Falta" in pg.inner_text(".explicacion-fase .nota"))
    pg.fill("#explicacion-M", "Elegí una relación 4.2 porque necesito par para arrancar en pendiente y velocidad final suficiente.")
    pg.click("#btn-valida-math"); pg.wait_for_timeout(500)
    ok("fase M completada con explicación", "✓" in pg.inner_text("#pill-M"), pg.inner_text("#pill-M"))
    pg.wait_for_timeout(3000)
    rev1 = pg.inner_text("#autosave-text")
    # recarga: se restaura
    pg.reload(); esperar_carga(pg)
    ok("tras recargar se restaura el montaje", pg.inner_text("#contador-piezas").startswith("24"), pg.inner_text("#contador-piezas"))
    ok("tras recargar se restaura la fase", "✓" in pg.inner_text("#pill-M"))
    # conducción: energía acumulada y resultado guardado al reiniciar (SUB-13.09, 15.09)
    pg.keyboard.press("g"); pg.wait_for_timeout(600)
    pg.keyboard.down("w"); pg.wait_for_timeout(5000); pg.keyboard.up("w")
    dist = float(pg.inner_text("#telem-distance") or 0)
    ok("el carro avanza", dist > 3, f"{dist} m")
    ok("energía del recorrido visible", "Tracción" in pg.inner_text("#telem-energia") and not pg.inner_text("#telem-energia").startswith("Solar 0.0 Wh · Tracción 0.0"), pg.inner_text("#telem-energia"))
    pg.keyboard.down("w"); pg.evaluate("window.dispatchEvent(new Event('blur'))"); pg.wait_for_timeout(300)
    v1 = pg.inner_text("#telem-speed"); pg.wait_for_timeout(1500); v2 = pg.inner_text("#telem-speed"); pg.keyboard.up("w")
    ok("al perder el foco se suelta el acelerador", float(v2.split()[0]) <= float(v1.split()[0]) + 0.1, f"{v1} → {v2}")
    pg.keyboard.press("t"); pg.wait_for_timeout(700)
    ok("reiniciar guarda el resultado", "Resultado guardado" in pg.inner_text("#toast-alerta"), pg.inner_text("#toast-alerta"))
    pg.screenshot(path=f"{CAPTURAS}/04-conduccion.png")
    ok("sin errores de consola (alumno)", not [e for e in err if "favicon" not in e], err[:5])
    c.close()

    # ---- docente: lista y solo lectura
    c, pg, err = nueva()
    pg.goto(BASE + "sesion.html"); pg.get_by_text("Docente de demostración").click()
    pg.wait_for_url("**/catalogo.html"); pg.wait_for_selector("#alumnos tr")
    filas = pg.inner_text("#alumnos")
    ok("docente ve solo su grupo", "Alumno de demostración" in filas and "grupo B" not in filas, filas.replace("\n", " | ")[:200])
    pg.locator("#alumnos tr", has_text="Alumno de demostración").get_by_text("Abrir").click(); esperar_carga(pg)
    ok("docente ve el trabajo del alumno", pg.inner_text("#contador-piezas").startswith("24"))
    pg.keyboard.press("r"); pg.wait_for_timeout(400)
    ok("solo lectura bloquea desarmar", pg.inner_text("#contador-piezas").startswith("24"))
    ok("banner docente", pg.locator(".banner-docente").count() == 1)
    pg.screenshot(path=f"{CAPTURAS}/03-docente.png")
    ok("sin errores de consola (docente)", not [e for e in err if "favicon" not in e], err[:5])
    c.close(); nav.close()

fallos = [r for r in resultados if not r[1]]
print(f"\n{len(resultados) - len(fallos)}/{len(resultados)} comprobaciones pasan")
json.dump([{"prueba": n, "pasa": b, "detalle": str(d)} for n, b, d in resultados], open(f"{CAPTURAS}/e2e.json", "w"), ensure_ascii=False, indent=1)
sys.exit(1 if fallos else 0)
