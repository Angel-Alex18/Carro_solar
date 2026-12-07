# Registro de cambios

Formato: [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) · versiones [SemVer](https://semver.org/lang/es/).

## [Sin publicar] — 2026-12-07

### Añadido
- Vista despejada: botón «🖥️ Despejar» (o tecla **V**) oculta barra superior, lista de piezas, tablero y barra inferior; el botón flotante «👁️ Mostrar interfaz» (o **V**) los devuelve.
- El aviso de misión cumplida ofrece «Seguir conduciendo» además de «Volver al taller».

### Corregido
- **Botón «Volver al taller» sin efecto**: el motor físico volvía a marcar la misión como cumplida en cada paso, así que el aviso se reconstruía en cada fotograma y el clic nunca llegaba. Ahora el resultado se anuncia una sola vez por recorrido (cerrojo `missionResolved`, que `resetVehicle` rearma). Lo mismo para «Misión no superada».
- El texto del botón del aviso usa el idioma activo (antes estaba fijo en español).
- Si la acción de volver al taller fallara, el aviso se cierra igualmente en vez de bloquear la pantalla.
- Pruebas de regresión de la misión en `tests/fisica.test.js`.

## [2.0.0] — 2026-12-04

### Cambios incompatibles
- El progreso ya no se guarda en las claves globales `carro_solar_assembly_progress_v4` / `carro_solar_steam_progress_v3`.
  El estado completo vive en el contrato `carro-solar/estado` v1 y se guarda por **usuario y proyecto** (servidor o almacén local con prefijo).
  El avance antiguo se ofrece para importar **a mano** (no se importa solo: podría ser de otra persona).
- El modo profesor ya no se activa con el botón «Alumno/Profesor» ni con `?role=teacher` / `?modo=profesor`: el rol lo decide el servidor.
- Node mínimo: ^20.19 o ≥ 22.12 (antes el README decía 18, con el que Vite 8 no arranca).
- Pack de batería modelado como LiFePO4 real: celdas 2,5–3,65 V (antes 2,8–4,2 V, propios de NMC). Los deslizadores del BMS cambian de rango.

### Añadido
- Integración STEAM: contexto de sesión, roles alumno/docente/administración, navegación al catálogo y al panel, cierre de sesión, sesión vencida con reintento con la misma cuenta.
- Autoguardado con espera (no por fotograma), revisiones, conflicto 409, cola local sin conexión e indicador de estado con reintento.
- Vista docente de solo lectura con datos del alumno, aviso de versión nueva y revisión de entregas (comentar, devolver, calificar).
- Entregas con versión fijada, configuración de cada experimento, clave de idempotencia y política de reentrega.
- Laboratorio con predicción obligatoria: transmisión (curva par–velocidad), solar (orientación), frenado (regeneración) y balance de energía.
- Bitácora de decisiones vinculada a la configuración, lecciones aprendidas con versiones y revisión docente.
- Reto central con restricciones, rutas introductoria/avanzada, modo exploración (no evalúa) y actividad de transferencia.
- Explicación escrita obligatoria para completar las fases M, S, T y A; retroalimentación conceptual en el cuestionario.
- Deshacer/rehacer del taller; el montaje automático queda marcado como demostración.
- Daños reproducibles (semilla) y separación entre consecuencias físicas y reglas del juego.
- Energía acumulada (solar, tracción, regenerada, pérdidas), porcentaje recuperado con denominador declarado y texto de la protección BMS activa.
- Importación con vista previa, límites de tamaño, validación de versión/ids/números; CSV con unidades, versión del modelo y neutralización de fórmulas.
- Niveles de calidad gráfica, sensibilidad de dirección, centrado de cámara, foco visible, movimiento reducido y diseño para pantallas pequeñas.
- Suite de pruebas propia (`npm test`), prueba de navegador (`npm run e2e`), auditoría del repositorio y CI.

### Corregido
- Los ceros válidos (p. ej. regeneración 0, pendiente 0) ya no se sustituyen por valores por defecto (`||` → validación numérica).
- La regeneración aplicaba el límite de par del motor en la rueda (recuperaba ~1 %); ahora el par se limita en el eje del motor (× relación).
- Sin batería instalada ya no se suponen 5,2 kWh.
- Restaurar ya no pierde las piezas desprendidas ni duplica efectos aerodinámicos; la reconstrucción es determinista.
- El color de la carrocería no altera la física; el concepto aerodinámico se aplica como factor explícito sobre las piezas.
- Física con subpasos fijos de 1/120 s: resultados casi independientes de los FPS y estables ante pausas largas.
- Si un modelo GLB falla, se muestra una caja de sustitución y un aviso en lugar de detener la carga.
- `alert()` bloqueantes sustituidos por avisos en la página.

### Retirado
- `progress-manager.js` (guardado global en localStorage): archivado en `docs/historico/progress-manager-v4.js`.
- `node_modules/` y `dist/` del repositorio.

## [1.0.0]
- Versión original del equipo: escena 3D, 24 piezas, fases STEAM, conducción y telemetría.
