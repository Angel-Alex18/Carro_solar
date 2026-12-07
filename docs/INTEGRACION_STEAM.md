# Integración con la plataforma STEAM

Estado: **preparado del lado del carro**. Lo marcado con `[CONFIRMAR-STEAM]` depende de datos o código de la plataforma
que no estaban disponibles (contrato real de identidad/guardado, versión de Babylon de la casa, compilación compartida).

## 1. Identificador, entrada y catálogo (SUB-02.01–02.03, 02.08)
| Dato | Valor |
|---|---|
| Identificador del proyecto | `carro-solar` (`PROYECTO_ID` en `server/api.js`, `src/core/guardado.js`, `src/core/almacen-usuario.js`) |
| Identificador en STEAM | `carro-solar` mientras STEAM no asigne otro `[CONFIRMAR-STEAM]` |
| Entrada de compilación | `index.html` (las páginas `sesion.html` y `catalogo.html` son **solo** de la demostración) |
| Parámetros de entrada | `?proyecto=carro-solar` (otro valor → 404) · `?alumno=<id>` (solo docentes; abre en solo lectura) · `#entrega` abre la entrega |
| Rutas de recursos | relativas (`./modelos/…`, `base: "./"`): funciona bajo cualquier subruta de la plataforma (SUB-02.07) |

## 2. Contrato con la plataforma: el puerto (SUB-03.x, 05.01, 10.01, 21.01)
El carro no llama a la plataforma directamente: usa `puerto()` de `src/core/puerto-steam.js`.
- Si la plataforma define `globalThis.STEAM.puerto`, se usa ese objeto (`PuertoPlataforma`); debe implementar **todos** los métodos de `METODOS_PUERTO`
  o la carga falla con un mensaje que nombra los que faltan.
- Si no, se usa `PuertoLocal`, que habla con la API de demostración (`server/api.js`) con los mismos datos.

| Método | Uso |
|---|---|
| `contexto({proyecto, alumno})` | usuario, rol, `soloLectura`, `alumnoConsultado`, URLs del catálogo/panel/salida/acceso |
| `cargarTrabajo(alumno?)`, `guardarTrabajo(cuerpo)` | estado completo con `revision`; 409 si la base no coincide |
| `leerAvance`, `guardarAvance`, `guardarCuestionario` | avance de lecciones y cuestionario por proyecto |
| `estadoProyecto`, `listarAlumnos` | catálogo (Comenzar/Continuar/Ver entrega) y lista docente |
| `entregar`, `listarEntregas`, `disenoEntregado`, `revisarEntrega` | entrega con versión fijada y revisión docente |
| `enviarEventos` | telemetría educativa con `evento_id` (sin duplicados) y física agregada |
| `revisionesLecciones`, `revisarLeccion`, `leccionesGrupo`, `registrarUsoLeccion` | lecciones aprendidas |
| `cerrarSesion` | cierre compartido |

**Errores**: 401 → página de acceso (sesión vencida conserva los cambios en una cola local y reintenta con la **misma** cuenta); 403 → mensaje de permiso, nunca «guardado»; 409 → diálogo de conflicto; 413/422 → mensaje de validación.

## 3. Estado guardado (SUB-04.x, 08.04, 08.05, 08.07)
- Esquema `carro-solar/estado` versión 1: `data/schemas/estado-carro-v1.schema.json`, validación en `src/core/estado-carro.js` (cliente y servidor usan la misma función).
- Secciones: `configuracion` (transmisión, solar, ambiente, BMS, carrocería) · `montaje` (24 piezas por id: mesa/montada/desprendida y quién la montó) · `resultados` (última conducción) · `aprendizaje` (fases, cuestionario, bitácora, lecciones, experimentos).
- Tamaño máximo 256 KB `[CONFIRMAR-STEAM: límite real del servicio]`.
- Política de recuperación: el SoC vuelve al 88 % de taller, el carro aparece en el taller, velocidad y entradas a cero (los resultados de la última conducción sí se guardan).

## 4. Vite 8 frente a Vite 5 (SUB-02.04)
El carro usa Vite 8 (rolldown). Si la casa compila con Vite 5:
- **Opción A (recomendada)**: compilar el carro por separado (`npm run build`) y publicar `dist/` bajo la subruta del proyecto. No hay conflicto de herramientas; las rutas son relativas.
- **Opción B**: integrarlo en la compilación de la casa. `vite.config.js` solo usa opciones comunes a Vite 5 y 8 (`base`, `server.proxy`, `build.rollupOptions.input`, `resolve.dedupe`), y el código no usa APIs de Vite. Hay que añadir `index.html` del carro como entrada.
La decisión es del equipo de la plataforma `[CONFIRMAR-STEAM]`.

## 5. Babylon (SUB-02.05, 02.06)
- El carro usa `@babylonjs/core` y `@babylonjs/loaders` 9.32.1.
- `resolve.dedupe` asegura una sola copia en una compilación compartida. Si la casa usa otra versión mayor, hay que alinear ambas `[CONFIRMAR-STEAM]`.

## 6. Estilos (SUB-02.09)
Las reglas nuevas cuelgan de clases propias (`.carro-*`, `.banner-docente`, `.tabla-carro`, `.explicacion-fase`…). Las reglas originales de `style.css` usan
selectores genéricos (`body`, `button`, `.glass-panel`); si el carro se monta dentro de una página de la casa (opción B) conviene envolverlas bajo un contenedor `#carro-app`.
Con la opción A cada proyecto es una página propia y no hay interferencia.

## 7. Permisos (SUB-08.x, 09.x)
| Acción | Alumno | Docente | Administración |
|---|---|---|---|
| Leer su trabajo | ✓ | — | — |
| Leer trabajo de alumnos | — | solo de sus grupos | todos |
| Escribir trabajo | solo el suyo | nunca | nunca |
| Entregar | ✓ | — | — |
| Comentar/devolver/calificar | — | sus grupos | — |
El cliente no decide nada de esto: el servidor ignora `soloLectura` o `rol` enviados por el navegador. Los atajos y botones que modifican están bloqueados en solo lectura,
y en esa vista no hay autoguardado (el docente puede conducir una copia en memoria).

## 8. Telemetría (SUB-21.01–21.04)
- **Educativa** (`TelemetriaCarro.educativo`): entrega, fase completada, experimento con predicción… con `evento_id`, sesión, actividad y revisión.
- **Física** (`fisicaMuestra`): agregada por recorrido, no por fotograma. Ambas se envían en lotes; el servidor descarta `evento_id` repetidos.

## 9. Pendiente del lado de STEAM
1. Implementación de `globalThis.STEAM.puerto` (o confirmar que la API de demostración coincide con la real).
2. Identificador definitivo, tarjeta en el catálogo y enlace al panel.
3. Decisión Vite 5/8 (sección 4) y versión de Babylon de la casa.
4. Límite real de tamaño del guardado.
5. Prueba de regresión de la casa con el carro integrado.
