# Carro Solar STEAM 🏎️☀️

Simulador educativo 3D (Babylon.js + Vite) para **diseñar, ensamblar y probar un vehículo solar** siguiendo cinco fases STEAM:
M (transmisión), S (fotovoltaica), E (montaje de 24 piezas), T (BMS LiFePO4 y regeneración) y A (carrocería y aerodinámica).

Versión **2.0.0** — integración con la plataforma STEAM (identidad, guardado por alumno, supervisión docente, entregas),
modelo físico revisado y suite de pruebas. Cambios en [CHANGELOG.md](CHANGELOG.md).

---

## Requisitos

| Herramienta | Versión | Motivo |
|---|---|---|
| Node.js | **^20.19 o ≥ 22.12** (`.nvmrc`: 22.12) | Vite 8 y rolldown lo exigen (`engines` de sus paquetes). Con Node 18 Vite no arranca. |
| npm | ≥ 10 | `npm ci` con `package-lock.json` v3 |
| Navegador | Chrome/Edge/Firefox recientes con WebGL 2 | |
| Python 3 + Playwright | opcional | solo para la prueba de navegador (`npm run e2e`) |

## Comandos

```bash
npm ci                # instalación limpia y reproducible desde package-lock.json
npm run dev           # Vite en http://localhost:5173 (la API /api se reenvía al servidor de demostración)
npm run servidor      # API de demostración en http://localhost:3300 (cuentas en /sesion.html); úsalo junto con dev
npm run demo          # TODO en uno, sin compilar: API + aplicación en http://localhost:3300/sesion.html
npm run build         # compila en dist/ (no se versiona)
npm run demo:dist     # sirve dist/ con la API
npm test              # pruebas unitarias e integración (node --test, sin dependencias extra)
npm run auditar       # repositorio: exclusiones, versión de Node, binarios del lock, modelos y procedencia
npm run validar       # auditar + test + build (lo mismo que ejecuta CI)
npm run e2e           # recorrido real en navegador (requiere `npm run demo` en otra terminal)
```

> `node_modules/` y `dist/` **no** se versionan. Si tu copia los trae (versiones anteriores incluían binarios de Windows),
> bórralos y ejecuta `npm ci`.

### Cuentas de demostración (`npm run demo` → `/sesion.html`)

| Cuenta | Rol | Qué puede hacer |
|---|---|---|
| `alumno-demo`, `alumna-2` | alumno · grupo A | su propio carro, experimentos, bitácora, entrega |
| `alumno-b1` | alumno · grupo B | ídem |
| `docente-demo` | docente · grupo A | ver (solo lectura) el trabajo de su grupo, comentar, devolver, calificar |
| `docente-b` | docente · grupo B | ídem con el grupo B |
| `admin-demo` | administración | ver todo en solo lectura |

En STEAM estas páginas no existen: la identidad, el rol y el catálogo los da la plataforma (ver [docs/INTEGRACION_STEAM.md](docs/INTEGRACION_STEAM.md)).

## Estructura

```
index.html, app.js, style.css     Página del carro (escena, taller, conducción)
sim-physics.js                    Motor físico (pasos fijos de 1/120 s)
steam-manager.js                  Ventanas de las fases M-S-E-T-A
sesion.html, catalogo.html        Páginas SOLO de la demostración
src/core/                         Lógica sin interfaz (probada con node --test)
  catalogo-piezas.js              Definición única de las 24 piezas
  estado-carro.js                 Contrato de estado `carro-solar/estado` v1, validación, migración
  vehiculo.js                     Piezas + configuración → parámetros del motor físico (aplicación única)
  guardado.js, puerto-steam.js    Autoguardado con revisiones y puerto hacia STEAM
  almacen-usuario.js              Almacenamiento local separado por proyecto y usuario
  importacion.js                  Importar/exportar JSON y CSV
  experimentos.js, evaluacion.js  Experimentos comparables y evaluación por evidencias
  danos.js, bitacora.js, lecciones.js, pedagogia.js, telemetria.js, entrega.js
src/ui/                           Interfaz de integración (diálogos, sesión, laboratorio, bitácora, entrega)
server/                           API de demostración (identidad, guardado, entregas) y servidor estático
data/db/usuarios.json             Cuentas de demostración · data/schemas/ esquema JSON del estado
public/modelos/                   29 modelos GLB (procedencia en docs/CREDITOS_Y_LICENCIAS.md)
tests/                            Pruebas (física, estado, evaluación, guardado, API, i18n, aprendizaje)
tools/                            Auditoría del repositorio y prueba de navegador
docs/                             Modelo físico, integración, arquitectura, créditos, especificaciones
```

## Controles

| Tecla | Acción |
|---|---|
| **E / Q** | Montar siguiente pieza / quitar la última |
| **M** | Montaje automático de demostración (no cuenta como trabajo del alumno) |
| **R** | Desarmar todo · **X** vista explosionada · **H** guía |
| **Ctrl+Z / Ctrl+Y** | Deshacer / rehacer operaciones del taller |
| **G** | Abrir portón |
| **W / S** o flechas | Acelerar / frenar (freno normal: mezcla regenerativo + fricción según el ajuste del BMS) |
| **A / D** | Dirección (sensibilidad ajustable en la barra inferior) |
| **Espacio** | Freno de emergencia: fricción máxima, sin regeneración |
| **T** | Volver al taller y reparar (el resultado de la conducción se guarda antes) |
| **C / F** | Cambiar cámara / centrar la cámara en el carro |
| **L** | Laboratorio de experimentos |

Los atajos no actúan mientras escribes en un formulario ni con un diálogo abierto; al cambiar de ventana se sueltan el acelerador y el giro.
En la vista docente los atajos que modifican el trabajo están bloqueados.

## Documentación

- [docs/MODELO_FISICO.md](docs/MODELO_FISICO.md) — supuestos, unidades, fuentes y límites del modelo.
- [docs/INTEGRACION_STEAM.md](docs/INTEGRACION_STEAM.md) — contrato con la plataforma, Vite 8 vs 5, Babylon, rutas, permisos.
- [docs/ARQUITECTURA.md](docs/ARQUITECTURA.md) — módulos, interfaces y estados taller/conducción/pausa.
- [docs/CREDITOS_Y_LICENCIAS.md](docs/CREDITOS_Y_LICENCIAS.md) — dependencias y procedencia de los modelos.
- [docs/especificaciones/MATRIZ_TRAZABILIDAD.md](docs/especificaciones/MATRIZ_TRAZABILIDAD.md) — estado de las 240 tareas.

## Equipo

Ver [Integrantes.txt](Integrantes.txt).
