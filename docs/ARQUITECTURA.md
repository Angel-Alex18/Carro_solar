# Arquitectura e interfaces (SUB-11.01–11.10)

```
            ┌────────────── src/ui/integracion.js ──────────────┐
            │ sesión · guardado · docente · laboratorio · bitácora│
            │ entrega · reto · importar/exportar                  │
            └───────▲───────────────────────────┬────────────────┘
       obtenerEstado│ aplicarEstado              │ puerto()
┌───────────────────┴──────┐            ┌────────▼─────────┐
│ app.js (escena, taller,  │            │ puerto-steam.js  │──► STEAM / server/api.js
│ conducción, cámaras)     │            └──────────────────┘
│   │ catálogo-piezas ─┐   │
│   ▼                  ▼   │
│ vehiculo.especificaciones │──► aplicarAlMotor ──► sim-physics.js
│ steam-manager (fases)     │
└───────────────────────────┘
estado-carro.js: contrato, validación, captura, reconstrucción, migración (lo usan app, servidor, importación y pruebas)
```

## Módulos y responsabilidades
| Módulo | Entrada → salida | Depende de |
|---|---|---|
| `catalogo-piezas.js` | — → `PIEZAS_DATA` (24 piezas, congeladas) | nada (definición única, SUB-11.04) |
| `estado-carro.js` | piezas + progreso + configuración → estado v1; estado → `planReconstruccion` | catálogo |
| `vehiculo.js` | ids montados + concepto → especificaciones; `aplicarAlMotor(física, spec, config)` | catálogo |
| `sim-physics.js` | entradas + parámetros → telemetría, energía | nada |
| `experimentos.js` | configuración → resultados comparables (paso fijo) | física, vehiculo |
| `evaluacion.js` | estado + cuestionario + revisión docente → puntuación con evidencias | rúbrica |
| `guardado.js` | `obtenerEstado()` → envíos con revisión; estados visibles | puerto, almacén |
| `importacion.js` | archivo → vista previa / estado; estado → JSON/CSV | estado-carro |
| `danos.js` | velocidad + semilla → daño y piezas desprendidas | — |
| `bitacora.js`, `lecciones.js`, `pedagogia.js`, `entrega.js`, `telemetria.js` | datos de aprendizaje | — |

## Interfaces entre montaje, física, progreso y evaluación (SUB-11.10)
- **Montaje → física**: solo a través de `syncPhysicsFromAssembledParts()` en `app.js`, que llama a `aplicarAlMotor` (idempotente: aplicar dos veces da el mismo resultado; SUB-11.07, 06.03).
- **Montaje/progreso → guardado**: `obtenerEstado()` (captura) y `aplicarEstado(estado)` (reconstrucción). Ningún otro código escribe almacenamiento.
- **Física → resultados**: `registrarConduccion()` copia la energía y los datos del recorrido a `resultados.ultimaConduccion` antes de reiniciar (SUB-13.09).
- **Resultados → evaluación**: `evaluar()` solo puntúa con evidencias (experimentos con predicción, montaje propio, explicación); sin ellas devuelve «Evidencia insuficiente».

## Estados de la aplicación (SUB-11.06)
| Estado | Se entra | Se sale | Entradas activas |
|---|---|---|---|
| Taller | carga, `T`, reparar | 24 piezas + `W` con portón abierto | montar/quitar, cámaras, fases |
| Conducción | mover el carro con las piezas completas | `T`, misión cumplida/fallida | W/A/S/D, Espacio, cámaras |
| Pausa | cualquier diálogo abierto | cerrar el diálogo | ninguna de conducción (se sueltan) |
| Solo lectura | rol ≠ alumno | — | cámaras y conducción de una copia en memoria |

`aplicarEstado` es la **función única para restablecer** (SUB-11.08): reconstruye piezas, configuración y motor, y aplica la política de recuperación.

## Liberación de recursos (SUB-11.09)
Al salir por la navegación de sesión se guarda y se cambia de página (el navegador libera WebGL, audio y temporizadores).
No hay montaje/desmontaje del carro dentro de una aplicación de una sola página; si STEAM lo necesitara (opción B de integración), habría que añadir
`engine.dispose()`, cerrar el `AudioContext` y retirar los manejadores de `window` — pendiente y anotado en la matriz.
