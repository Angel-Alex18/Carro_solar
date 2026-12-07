# Matriz de trazabilidad — 240 tareas del Carro Solar

Cada tarea conserva su tipo original (C corrección · I integración · P propuesta · V verificación) y su identificador `SUB-AA.NN` (área.número), el mismo que aparece en comentarios del código y en los nombres de las pruebas.

**Estados**: **Hecho** (implementado y con evidencia) · **Preparado · falta STEAM** (lado del carro listo; depende de datos o código de la plataforma) · **Parcial** · **Decisión documentada** · **Pendiente · requiere personas/equipo** (no se puede hacer desde el código).

Las referencias de Instagram de la lista no se pudieron abrir (el sitio no permite su lectura automática); no se usaron.

## 1. Repositorio y preparación — prioridad inmediata

| ID | Tipo | Tarea | Estado | Evidencia |
|---|---|---|---|---|
| SUB-01.01 | C | dejar de versionar node_modules. | Hecho | .gitignore; el ZIP entregado no trae node_modules; `npm run auditar` falla si se versionan |
| SUB-01.02 | C | incorporar reglas de exclusión para dependencias y archivos temporales. | Hecho | .gitignore (dependencias, dist, datos generados, temporales del sistema) |
| SUB-01.03 | P | separar los archivos compilados de las fuentes de desarrollo. | Hecho | dist/ fuera del repositorio; se genera con `npm run build` |
| SUB-01.04 | V | comprobar una instalación limpia usando el archivo de dependencias bloqueadas. | Parcial | package-lock.json con binarios Linux/Windows/macOS (auditado); `npm ci` no se pudo ejecutar aquí (sin red) → lo ejecuta CI |
| SUB-01.05 | V | comprobar que las versiones declaradas se puedan instalar reproduciblemente. | Parcial | CI con Node 20.19 y 22 (`.github/workflows/ci.yml`); pendiente su primera ejecución en GitHub |
| SUB-01.06 | C | alinear la versión de Node recomendada con los requisitos reales de las herramientas. | Hecho | engines ^20.19 || ≥22.12 (lo que exigen Vite 8 y rolldown), .nvmrc, README; la auditoría lo comprueba |
| SUB-01.07 | P | documentar los comandos de desarrollo, compilación y validación. | Hecho | README «Comandos»: dev, servidor, demo, build, test, auditar, validar, e2e |
| SUB-01.08 | P | definir una estructura de carpetas para código, recursos y pruebas. | Hecho | src/core, src/ui, server, tests, tools, docs, public/modelos (README «Estructura») |
| SUB-01.09 | P | registrar cambios por versión. | Hecho | CHANGELOG.md (2.0.0 con cambios incompatibles) |
| SUB-01.10 | V | revisar licencias y procedencia de modelos y recursos. | Parcial | docs/CREDITOS_Y_LICENCIAS.md: licencias de dependencias y huellas de los 29 GLB; falta que el equipo confirme el origen de los STL |

## 2. Integración técnica con STEAM — prioridad inmediata

| ID | Tipo | Tarea | Estado | Evidencia |
|---|---|---|---|---|
| SUB-02.01 | I | incorporar el carro al catálogo con un identificador propio. | Preparado · falta STEAM | id `carro-solar` en API, guardado y almacén; tarjeta en catálogo de demostración; falta registrarlo en el catálogo real |
| SUB-02.02 | I | definir su dirección de entrada dentro de la plataforma. | Preparado · falta STEAM | entrada index.html y parámetros documentados (docs/INTEGRACION_STEAM.md §1); falta la ruta real en STEAM |
| SUB-02.03 | I | recibir el identificador del proyecto desde la navegación. | Hecho | ?proyecto= se envía a api/contexto; otro proyecto → 404 (api.test SUB-08.06) |
| SUB-02.04 | I | resolver la diferencia entre Vite 8 y Vite 5. | Decisión documentada | docs/INTEGRACION_STEAM.md §4: opción A (compilación propia) u opción B; vite.config.js solo usa opciones comunes a Vite 5 y 8 |
| SUB-02.05 | V | comprobar compatibilidad entre las versiones de Babylon. | Preparado · falta STEAM | carro en Babylon 9.32.1; falta conocer la versión de la casa |
| SUB-02.06 | I | evitar cargar dos copias del motor 3D. | Preparado · falta STEAM | resolve.dedupe de @babylonjs/core y loaders; verificable solo en la compilación compartida |
| SUB-02.07 | I | adaptar las rutas de los modelos a la compilación compartida. | Hecho | rutas relativas ./modelos/ y base "./"; e2e carga los 29 GLB |
| SUB-02.08 | I | integrar la página del carro como una entrada de compilación. | Parcial | vite.config.js con entradas index/sesion/catalogo; Vite no corre en este entorno (binarios de Windows en node_modules, sin red) → lo valida CI |
| SUB-02.09 | I | aislar estilos para no afectar otras pantallas. | Parcial | estilos nuevos bajo clases propias; los selectores originales genéricos siguen en style.css (pauta en INTEGRACION_STEAM §6) |
| SUB-02.10 | V | comprobar que los cambios no alteren el funcionamiento de la casa. | Preparado · falta STEAM | requiere la suite de la casa |

## 3. Identidad y acceso — prioridad inmediata

| ID | Tipo | Tarea | Estado | Evidencia |
|---|---|---|---|---|
| SUB-03.01 | I | reutilizar el inicio de sesión de STEAM. | Preparado · falta STEAM | puerto().contexto() usa el de STEAM si se inyecta; inicio de sesión de demostración mientras tanto |
| SUB-03.02 | I | obtener el alumno desde la sesión autenticada. | Hecho | api/contexto (el cliente nunca envía su id); api.test, guardado.test SUB-03.02 |
| SUB-03.03 | I | reconocer roles reales de alumno, docente y administrador. | Hecho | alumno/docente/administración en server/api.js; api.test SUB-03.03 |
| SUB-03.04 | C | sustituir la activación libre de “profesor” por permisos verificados. | Hecho | botón y ?role=teacher eliminados; rol del servidor; e2e «rol desde servidor» |
| SUB-03.05 | I | redirigir al acceso cuando no exista sesión válida. | Hecho | 401 → sesion.html?volver=… (obtenerContexto); api.test SUB-03.05 |
| SUB-03.06 | I | gestionar sesiones vencidas durante el trabajo. | Hecho | diálogo de sesión vencida + cola local + reintento con la misma cuenta; api.test SUB-03.06 |
| SUB-03.07 | I | enlazar al panel correspondiente al usuario. | Hecho | «Mi panel» en la barra (catalogo.html#panel en demo) |
| SUB-03.08 | I | incorporar navegación de regreso al catálogo. | Hecho | «← Catálogo» guarda antes de salir; e2e «navegación de sesión» |
| SUB-03.09 | I | reutilizar el cierre de sesión compartido. | Preparado · falta STEAM | «Salir» usa puerto().cerrarSesion(); falta el cierre compartido real |
| SUB-03.10 | V | comprobar que cambiar de cuenta no recupere avances ajenos. | Hecho | almacén por usuario y proyecto; api.test SUB-03.10, guardado.test SUB-05.02/03.10 |

## 4. Contrato de estado — prioridad inmediata

| ID | Tipo | Tarea | Estado | Evidencia |
|---|---|---|---|---|
| SUB-04.01 | I | definir un esquema de estado específico del carro. | Hecho | esquema carro-solar/estado + data/schemas/estado-carro-v1.schema.json — tests/estado.test.js |
| SUB-04.02 | I | mantener una versión explícita de ese esquema. | Hecho | VERSION_ESQUEMA=1 validada — tests/estado.test.js |
| SUB-04.03 | I | conservar identificadores estables de las piezas. | Hecho | ids 1–24 del catálogo único; duplicados/desconocidos rechazados — tests/estado.test.js |
| SUB-04.04 | I | distinguir configuración del vehículo y resultados de conducción. | Hecho | secciones configuracion / resultados separadas — tests/estado.test.js |
| SUB-04.05 | I | conservar montaje y desmontaje de componentes. | Hecho | montaje por pieza: mesa/montada/desprendida + autor — tests/estado.test.js |
| SUB-04.06 | C | resolver la inconsistencia entre guardar y restaurar piezas desprendidas. | Hecho | las desprendidas se guardan y se restauran (antes se perdían) — tests/estado.test.js |
| SUB-04.07 | I | conservar parámetros configurables de transmisión. | Hecho | transmisión con rango 2–8 — tests/estado.test.js |
| SUB-04.08 | I | conservar configuración solar y ambiental. | Hecho | solar y ambiente (viento, pendiente, sombra) — tests/estado.test.js |
| SUB-04.09 | I | conservar configuración de batería y BMS. | Hecho | BMS LFP y regeneración — tests/estado.test.js |
| SUB-04.10 | I | conservar diseño visual y parámetros aerodinámicos elegidos. | Hecho | concepto y color de carrocería; Cd·A recalculado al restaurar — tests/estado.test.js |

## 5. Persistencia remota — prioridad inmediata

| ID | Tipo | Tarea | Estado | Evidencia |
|---|---|---|---|---|
| SUB-05.01 | I | conectar el estado con el servicio de guardado de STEAM. | Preparado · falta STEAM | guardarTrabajo por el puerto; servidor de demostración con el mismo contrato |
| SUB-05.02 | C | sustituir las claves locales compartidas por almacenamiento identificado por usuario y proyecto. | Hecho | claves carro.<proyecto>.u.<usuario>.*; las globales v3/v4 solo se leen para migrar |
| SUB-05.03 | I | guardar cuestionarios en el servidor. | Hecho | cuestionario dentro del estado y en /api/avance por lección (registrarLeccion); api.test SUB-05.03 |
| SUB-05.04 | I | guardar avance de lecciones por proyecto. | Hecho | leccionesVistas por proyecto y alumno; api.test SUB-05.04 (además se corrigió la ruta del puerto local, que apuntaba a una inexistente) |
| SUB-05.05 | I | conectar los cambios relevantes con el autoguardado. | Hecho | notificarCambio() en montaje, fases, BMS, transmisión, daños y conducción |
| SUB-05.06 | I | evitar guardados por cada fotograma. | Hecho | espera de 1,5 s + intervalo de 20 s; nada se guarda por fotograma |
| SUB-05.07 | I | mostrar cuándo existen cambios pendientes. | Hecho | indicador pendiente/guardando/guardado/local/sesión vencida; guardado.test |
| SUB-05.08 | I | mostrar la última confirmación del servidor. | Hecho | «Guardado ✓ · fecha · rev. N» (e2e) |
| SUB-05.09 | I | permitir reintentos después de un fallo. | Hecho | botón ↻ Reintentar; guardado.test |
| SUB-05.10 | V | comprobar que cambios concurrentes con un guardado no se pierdan. | Hecho | revisiones + conflicto 409 + cambios durante un envío; guardado.test, api.test SUB-05.10 |

## 6. Recuperación y continuidad — prioridad inmediata

| ID | Tipo | Tarea | Estado | Evidencia |
|---|---|---|---|---|
| SUB-06.01 | I | cargar el avance remoto al entrar. | Hecho | cargarInicial() al entrar; e2e «tras recargar se restaura» |
| SUB-06.02 | I | reconstruir el montaje de forma determinista. | Hecho | planReconstruccion ordenada por id; estado.test SUB-06.02 |
| SUB-06.03 | V | comprobar que restaurar repetidamente no duplique efectos aerodinámicos. | Hecho | aplicarAlMotor idempotente; fisica.test SUB-06.03 |
| SUB-06.04 | V | comprobar que se recuperen los valores mostrados en los controles. | Hecho | controles M/S/T/A y fases desde el estado; estado.test SUB-06.04 + e2e |
| SUB-06.05 | I | definir si se restaura o reinicia el estado de carga de la batería. | Decisión documentada | se reinicia al 88 % de taller (POLITICA_RECUPERACION) |
| SUB-06.06 | I | definir si se restaura o reinicia la posición en pista. | Decisión documentada | se reinicia en el taller |
| SUB-06.07 | I | definir qué sucede con velocidad y entradas de conducción al recuperar. | Decisión documentada | velocidad y entradas a cero; teclas soltadas |
| SUB-06.08 | V | probar recuperación después de cerrar el navegador. | Parcial | e2e recarga la página y recupera; cola local + sendBeacon al cerrar; falta prueba cerrando el navegador entero |
| SUB-06.09 | V | probar recuperación desde otro equipo. | Parcial | el estado vive en el servidor por usuario (api.test con dos clientes); falta prueba en dos equipos físicos |
| SUB-06.10 | P | ofrecer una migración explícita del avance local previo. | Hecho | diálogo «Importar a mi cuenta» del avance v3/v4 (migrarDesdeV4, conserva desprendidas) |

## 7. Importación y exportación — prioridad alta

| ID | Tipo | Tarea | Estado | Evidencia |
|---|---|---|---|---|
| SUB-07.01 | V | validar versiones de archivos importados. | Hecho | analizarImportacion; tests/estado.test.js SUB-07.01 |
| SUB-07.02 | V | rechazar identificadores de piezas desconocidos. | Hecho | tests/estado.test.js SUB-07.02 |
| SUB-07.03 | V | rechazar números no finitos. | Hecho | tests/estado.test.js SUB-07.03 |
| SUB-07.04 | V | comprobar límites de tamaño antes de procesar un archivo. | Hecho | límite 512 KB antes de leer; tests/estado.test.js |
| SUB-07.05 | P | mostrar una vista previa antes de reemplazar el trabajo. | Hecho | diálogo de vista previa con resumen antes de reemplazar |
| SUB-07.06 | P | ofrecer cancelación sin modificar el estado actual. | Hecho | «Cancelar (no cambia nada)» |
| SUB-07.07 | V | comprobar exportación e importación de ida y vuelta. | Hecho | tests/estado.test.js SUB-07.07 (ida y vuelta) |
| SUB-07.08 | P | distinguir configuración, resultados y evidencia educativa en las exportaciones. | Hecho | JSON con secciones configuracion/resultados/evidencia |
| SUB-07.09 | P | incluir unidades y versión del modelo en el CSV. | Hecho | CSV con unidades y versión del modelo; tests/estado.test.js |
| SUB-07.10 | V | comprobar caracteres especiales y valores potencialmente interpretables como fórmulas en hojas de cálculo. | Hecho | celdaCsv neutraliza = + - @ tab; tests/estado.test.js SUB-07.10 |

## 8. Validaciones y permisos del servidor — prioridad inmediata

| ID | Tipo | Tarea | Estado | Evidencia |
|---|---|---|---|---|
| SUB-08.01 | I | validar quién puede consultar un carro guardado. | Hecho | tests/api.test.js SUB-08.01 |
| SUB-08.02 | I | validar quién puede modificarlo. | Hecho | tests/api.test.js SUB-08.02 |
| SUB-08.03 | I | comprobar qué alumnos puede revisar cada docente. | Hecho | tests/api.test.js (grupos) + e2e «docente ve solo su grupo» |
| SUB-08.04 | I | validar el esquema del estado recibido. | Hecho | validarEstado en el servidor; tests/api.test.js SUB-08.04 |
| SUB-08.05 | I | validar rangos técnicos de configuración. | Hecho | RANGOS en el servidor; tests/api.test.js SUB-08.05 |
| SUB-08.06 | I | rechazar proyectos inexistentes o no disponibles. | Hecho | tests/api.test.js SUB-08.06 |
| SUB-08.07 | V | comprobar el tamaño del guardado frente al límite de STEAM. | Parcial | límite 256 KB probado (estado.test SUB-08.04); falta el límite real de STEAM |
| SUB-08.08 | V | probar acceso con identificadores manipulados. | Hecho | tests/api.test.js SUB-08.08 |
| SUB-08.09 | V | comprobar que errores de autorización no se presenten como guardados exitosos. | Hecho | 403 nunca es «guardado»; tests/api.test.js SUB-08.09, guardado.test |
| SUB-08.10 | V | probar aislamiento entre casa, carro y otros proyectos. | Parcial | proyectos aislados en la API y el almacén (api.test SUB-08.10); falta probar junto a la casa |

## 9. Supervisión docente — prioridad inmediata

| ID | Tipo | Tarea | Estado | Evidencia |
|---|---|---|---|---|
| SUB-09.01 | I | abrir el carro desde el panel del docente. | Preparado · falta STEAM | ?alumno=<id> abre en solo lectura (catálogo docente de demo, e2e); falta el panel real |
| SUB-09.02 | I | recuperar el trabajo real del alumno seleccionado. | Hecho | cargarTrabajo(alumno) del servidor; e2e «docente ve el trabajo del alumno» |
| SUB-09.03 | I | mostrar alumno, proyecto y fecha consultada. | Hecho | banner con alumno, proyecto, fecha y revisión (e2e) |
| SUB-09.04 | I | implementar una vista de solo lectura. | Hecho | soloLectura del servidor; almacén en memoria; guardado.test SUB-09.04 |
| SUB-09.05 | V | bloquear modificaciones desde botones y atajos en esa vista. | Hecho | botones deshabilitados y atajos E/Q/M/R/T/Z/Y bloqueados; e2e «solo lectura bloquea desarmar» |
| SUB-09.06 | I | permitir mover cámaras para inspeccionar. | Hecho | cámaras libres en solo lectura |
| SUB-09.07 | I | mostrar parámetros y resultados del alumno. | Hecho | «Parámetros y resultados»: configuración, última conducción, experimentos, evidencia |
| SUB-09.08 | I | conectar actualizaciones externas del trabajo. | Hecho | sondeo cada 20 s y aviso «versión más reciente» |
| SUB-09.09 | V | impedir que la revisión genere guardados del docente. | Hecho | sin autoguardado ni beacon; tests/guardado.test.js SUB-09.04/09.09, tests/api.test.js |
| SUB-09.10 | P | permitir conducir una copia temporal sin alterar la entrega. | Hecho | conducción en una copia en memoria (no se guarda) |

## 10. Entrega y retroalimentación — prioridad inmediata

| ID | Tipo | Tarea | Estado | Evidencia |
|---|---|---|---|---|
| SUB-10.01 | I | añadir la entrega del proyecto a STEAM. | Preparado · falta STEAM | entregas por el puerto; servidor de demostración completo |
| SUB-10.02 | I | confirmar el guardado antes de entregar. | Hecho | guardarAhora antes de entregar; api.test |
| SUB-10.03 | I | asociar la entrega a una versión concreta. | Hecho | la entrega fija la revisión; api.test |
| SUB-10.04 | I | incluir la configuración utilizada en los experimentos entregados. | Hecho | configuración de cada experimento adjunta; tests/aprendizaje.test.js SUB-10.04 |
| SUB-10.05 | I | mostrar confirmación y fecha de entrega. | Hecho | confirmación con número y fecha |
| SUB-10.06 | I | definir la política de nuevas entregas. | Hecho | una a la vez; nueva solo si fue devuelta; tests/aprendizaje.test.js SUB-10.06 |
| SUB-10.07 | I | incorporar comentarios del docente. | Hecho | comentar/devolver/calificar; api.test |
| SUB-10.08 | I | mostrar resultados en el panel del alumno. | Hecho | estado y comentarios en «Entrega» y en el catálogo |
| SUB-10.09 | V | impedir duplicados por doble clic o reintentos. | Hecho | clave de idempotencia; api.test (reintentos → 1 entrega) |
| SUB-10.10 | V | probar el recorrido completo de entrega y revisión. | Parcial | api.test recorre entrega→revisión→reentrega con cuentas de prueba; falta con STEAM |

## 11. Estado y arquitectura interna — prioridad alta

| ID | Tipo | Tarea | Estado | Evidencia |
|---|---|---|---|---|
| SUB-11.01 | P | separar el montaje del código general de app.js. | Parcial | estado, catálogo, especificaciones y daños fuera de app.js; la escena del taller sigue en app.js |
| SUB-11.02 | P | separar controles de conducción y controles del taller. | Parcial | conducción y taller separados por estado y atajos; siguen en el mismo archivo |
| SUB-11.03 | P | separar representación visual y estado persistente. | Hecho | estado persistente en estado-carro.js; app.js solo captura/aplica |
| SUB-11.04 | P | centralizar la definición de componentes. | Hecho | src/core/catalogo-piezas.js (definición única) |
| SUB-11.05 | V | comprobar que las definiciones de piezas utilizadas por distintos módulos coincidan. | Hecho | tests/estado.test.js SUB-11.05 |
| SUB-11.06 | P | definir transiciones explícitas entre taller, conducción y pausa. | Decisión documentada | docs/ARQUITECTURA.md: taller / conducción / pausa / solo lectura |
| SUB-11.07 | P | centralizar la aplicación de parámetros al motor físico. | Hecho | aplicarAlMotor (vehiculo.js); sin llamadas sueltas a setBodyworkCdA |
| SUB-11.08 | P | disponer de una función única para restablecer un experimento. | Hecho | aplicarEstado() es la única función de restablecimiento |
| SUB-11.09 | V | comprobar liberación de eventos, sonidos y recursos al salir. | Parcial | blur/visibilidad sueltan controles; liberación completa del motor solo hace falta en la opción B (ARQUITECTURA) |
| SUB-11.10 | P | documentar las interfaces entre montaje, física, progreso y evaluación. | Hecho | docs/ARQUITECTURA.md «Interfaces» |

## 12. Experiencia de montaje — propuestas

| ID | Tipo | Tarea | Estado | Evidencia |
|---|---|---|---|---|
| SUB-12.01 | P | mostrar la función educativa y mecánica de la pieza seleccionada. | Parcial | la ficha técnica muestra función, material, masa y ΔCd; texto educativo por pieza limitado al del catálogo original |
| SUB-12.02 | P | explicar las dependencias antes de bloquear una instalación. | Parcial | la conducción explica qué piezas faltan; el montaje no bloquea por dependencias (no hay orden obligatorio que explicar) |
| SUB-12.03 | P | destacar el lugar de montaje sin depender únicamente del color. | Parcial | holograma de guía con forma de la pieza (no solo color); no se probó con daltonismo |
| SUB-12.04 | P | permitir inspeccionar una pieza antes de instalarla. | Hecho | selección en la lista o en la mesa muestra la ficha antes de montar |
| SUB-12.05 | P | mostrar cómo cambia la masa al instalar o retirar una pieza. | Hecho | masa total en telemetría y ficha por pieza |
| SUB-12.06 | P | mostrar cómo cambia la capacidad energética. | Hecho | capacidad 0 sin batería; especificaciones() la calcula |
| SUB-12.07 | P | mostrar qué modifica la aerodinámica y por qué. | Hecho | ΔCd/ΔA por pieza + concepto de carrocería explicado (MODELO_FISICO) |
| SUB-12.08 | P | incorporar deshacer y rehacer operaciones de taller. | Hecho | Ctrl+Z / Ctrl+Y; e2e «deshacer restaura la pieza» |
| SUB-12.09 | P | diferenciar montaje de demostración y trabajo realizado por el alumno. | Hecho | «por: automático/alumno» en cada pieza; estado.test SUB-12.09 |
| SUB-12.10 | V | comprobar que montar todo no se interprete automáticamente como dominio de ingeniería. | Hecho | tests/evaluacion.test.js SUB-12.10 |

## 13. Conducción y controles — verificaciones y propuestas

| ID | Tipo | Tarea | Estado | Evidencia |
|---|---|---|---|---|
| SUB-13.01 | V | comprobar equivalencia entre teclado y controles visibles. | Parcial | los botones de la barra llaman a las mismas funciones que las teclas; no hay prueba automática de cada par |
| SUB-13.02 | V | liberar aceleración y giro al perder el foco. | Hecho | blur/visibilitychange sueltan teclas; e2e «al perder el foco» |
| SUB-13.03 | V | evitar que los atajos se activen al escribir en un formulario. | Hecho | escribiendo(); e2e «escribir no dispara atajos» |
| SUB-13.04 | V | comprobar pausa al abrir diálogos que requieren atención. | Hecho | hayDialogoAbierto() pausa entradas; e2e (Esc cierra) |
| SUB-13.05 | P | ofrecer controles de sensibilidad de dirección. | Hecho | deslizador «Giro» en la barra (se recuerda por equipo) |
| SUB-13.06 | P | permitir centrar la cámara en el vehículo. | Hecho | tecla F |
| SUB-13.07 | V | comprobar colisiones de cámara y visibilidad del carro. | Pendiente · requiere personas/equipo | revisión visual de cámaras en el recorrido completo |
| SUB-13.08 | P | explicar la diferencia entre freno normal y de emergencia. | Hecho | S = normal con regeneración; Espacio = emergencia sin regenerar; fisica.test SUB-13.08 + texto en la barra |
| SUB-13.09 | V | comprobar que reiniciar posición no reinicie silenciosamente otros resultados. | Hecho | registrarConduccion() antes de reparar; e2e «reiniciar guarda el resultado» |
| SUB-13.10 | P | mostrar las condiciones necesarias para comenzar una prueba de conducción. | Hecho | aviso con las piezas que faltan y la condición |

## 14. Motor físico y consistencia numérica — prioridad alta

| ID | Tipo | Tarea | Estado | Evidencia |
|---|---|---|---|---|
| SUB-14.01 | C | aceptar ceros válidos sin sustituirlos por valores predeterminados. | Hecho | tests/fisica.test.js SUB-14.01 |
| SUB-14.02 | V | rechazar NaN e infinitos en entradas del modelo. | Hecho | tests/fisica.test.js SUB-14.02 |
| SUB-14.03 | V | comprobar independencia razonable respecto a la tasa de fotogramas. | Hecho | tests/fisica.test.js SUB-14.03/14.04 |
| SUB-14.04 | P | utilizar pasos de simulación controlados para experimentos comparables. | Hecho | tests/fisica.test.js SUB-14.03/14.04 |
| SUB-14.05 | V | probar estabilidad ante pausas largas del navegador. | Hecho | tests/fisica.test.js SUB-14.05 |
| SUB-14.06 | V | comprobar signos de fuerzas al conducir en reversa. | Hecho | tests/fisica.test.js SUB-14.06/14.07 |
| SUB-14.07 | V | comprobar transiciones entre velocidad positiva, cero y negativa. | Hecho | tests/fisica.test.js SUB-14.06/14.07 |
| SUB-14.08 | V | verificar unidades de todas las variables intercambiadas. | Hecho | tests/fisica.test.js SUB-14.08 |
| SUB-14.09 | P | documentar supuestos y límites del modelo. | Hecho | docs/MODELO_FISICO.md |
| SUB-14.10 | P | separar aleatoriedad visual de aleatoriedad que afecta resultados físicos. | Hecho | daños con semilla (danos.js); partículas no afectan la física |

## 15. Energía solar — propuestas y verificaciones

| ID | Tipo | Tarea | Estado | Evidencia |
|---|---|---|---|---|
| SUB-15.01 | V | distinguir irradiancia directa, difusa y reflejada en los cálculos. | Hecho | tests/fisica.test.js SUB-15.01/15.02/15.03 |
| SUB-15.02 | V | comprobar el significado del ángulo solar utilizado en cada pantalla. | Hecho | tests/fisica.test.js SUB-15.01/15.02/15.03 |
| SUB-15.03 | V | comparar la fórmula educativa con la del motor de conducción. | Hecho | tests/fisica.test.js SUB-15.01/15.02/15.03 |
| SUB-15.04 | V | comprobar generación con irradiancia cero. | Hecho | tests/fisica.test.js SUB-15.04/15.05 |
| SUB-15.05 | V | comprobar generación con paneles desmontados. | Hecho | tests/fisica.test.js SUB-15.04/15.05 |
| SUB-15.06 | V | comprobar límites del factor de sombra. | Hecho | tests/fisica.test.js SUB-15.06 |
| SUB-15.07 | P | explicar el efecto de temperatura sobre eficiencia. | Hecho | texto de la fase S + MODELO_FISICO (−0,36 %/°C) |
| SUB-15.08 | P | ofrecer experimentos comparables de orientación solar. | Hecho | Laboratorio → Solar (compararOrientacion) |
| SUB-15.09 | P | mostrar energía acumulada, además de potencia instantánea. | Hecho | energía solar acumulada en telemetría (Wh) |
| SUB-15.10 | P | identificar las fuentes de eficiencias y coeficientes utilizados. | Parcial | coeficientes y su origen en MODELO_FISICO; son valores típicos, falta referencia bibliográfica del curso |

## 16. Batería y BMS — propuestas y verificaciones

| ID | Tipo | Tarea | Estado | Evidencia |
|---|---|---|---|---|
| SUB-16.01 | V | comprobar coherencia entre la química declarada y sus parámetros. | Hecho | tests/fisica.test.js SUB-16.01/16.03 |
| SUB-16.02 | V | documentar la curva de tensión utilizada. | Hecho | MODELO_FISICO «Curva de tensión» (incluye su límite didáctico) |
| SUB-16.03 | V | comprobar consistencia entre kWh, Ah, tensión y número de celdas. | Hecho | tests/fisica.test.js SUB-16.01/16.03 |
| SUB-16.04 | V | asegurar límites coherentes del estado de carga. | Hecho | tests/fisica.test.js SUB-16.04/16.05/16.06 |
| SUB-16.05 | V | probar descarga cuando la batería está agotada. | Hecho | tests/fisica.test.js SUB-16.04/16.05/16.06 |
| SUB-16.06 | V | probar carga cuando la batería está llena. | Hecho | tests/fisica.test.js SUB-16.04/16.05/16.06 |
| SUB-16.07 | V | validar que el umbral inferior sea menor que el superior. | Hecho | tests/fisica.test.js SUB-16.07 |
| SUB-16.08 | P | explicar qué protección se activó y qué efecto tiene. | Hecho | línea «Protección» en telemetría |
| SUB-16.09 | P | mostrar el balance entre generación, tracción, pérdidas y batería. | Hecho | tests/fisica.test.js SUB-16.09 |
| SUB-16.10 | P | distinguir parámetros didácticos de configuraciones utilizables en hardware real. | Hecho | MODELO_FISICO + texto del BMS «modelo didáctico, no certificación» |

## 17. Motor y transmisión — propuestas y verificaciones

| ID | Tipo | Tarea | Estado | Evidencia |
|---|---|---|---|---|
| SUB-17.01 | V | comprobar coherencia entre par, velocidad y potencia. | Hecho | tests/fisica.test.js SUB-17.01 |
| SUB-17.02 | V | comprobar que la relación de transmisión afecte consistentemente la simulación. | Hecho | tests/fisica.test.js SUB-17.02/17.03/17.05 |
| SUB-17.03 | V | contrastar la velocidad teórica de la actividad con la velocidad alcanzable. | Hecho | tests/fisica.test.js SUB-17.02/17.03/17.05 |
| SUB-17.04 | P | explicar por qué la velocidad sin carga no equivale a velocidad en pista. | Hecho | Laboratorio → Transmisión: teórica vs alcanzable |
| SUB-17.05 | V | verificar límites de régimen del motor. | Hecho | tests/fisica.test.js SUB-17.02/17.03/17.05 |
| SUB-17.06 | V | comprobar el efecto de las inercias equivalentes. | Hecho | tests/fisica.test.js SUB-17.06 |
| SUB-17.07 | V | comprobar pérdidas de transmisión y del inversor sin duplicarlas. | Hecho | tests/fisica.test.js SUB-17.07 |
| SUB-17.08 | P | mostrar el punto de operación sobre una curva par–velocidad. | Hecho | curva par–velocidad SVG con punto de operación |
| SUB-17.09 | P | comparar distintas relaciones bajo el mismo recorrido. | Hecho | compararRelaciones (mismo recorrido, paso fijo) |
| SUB-17.10 | P | pedir una predicción de desempeño antes de conducir. | Hecho | predicción obligatoria antes de cada experimento (registrarExperimento lanza error sin ella) |

## 18. Frenado y regeneración — propuestas y verificaciones

| ID | Tipo | Tarea | Estado | Evidencia |
|---|---|---|---|---|
| SUB-18.01 | V | probar regeneración configurada en cero. | Hecho | tests/fisica.test.js SUB-18.01/18.03/18.04/18.05 |
| SUB-18.02 | V | comprobar límites de carga de batería durante el frenado. | Hecho | tests/fisica.test.js SUB-18.02 |
| SUB-18.03 | V | comprobar el umbral de velocidad para regenerar. | Hecho | tests/fisica.test.js SUB-18.01/18.03/18.04/18.05 |
| SUB-18.04 | V | verificar el complemento entre freno mecánico y regenerativo. | Hecho | tests/fisica.test.js SUB-18.01/18.03/18.04/18.05 |
| SUB-18.05 | V | comprobar que no se recupere más energía de la disponible. | Hecho | tests/fisica.test.js SUB-18.01/18.03/18.04/18.05 |
| SUB-18.06 | P | definir claramente el denominador del porcentaje recuperado. | Hecho | regenerada / tracción del mismo recorrido (MODELO_FISICO) |
| SUB-18.07 | P | mostrar energía recuperada acumulada. | Hecho | energía regenerada acumulada en telemetría |
| SUB-18.08 | P | comparar frenadas equivalentes con distintos ajustes. | Hecho | Laboratorio → Frenado (compararFrenadas) |
| SUB-18.09 | P | distinguir potencia regenerativa instantánea y energía recuperada. | Hecho | potencia instantánea (estado regen) y energía (Wh) por separado |
| SUB-18.10 | P | justificar los objetivos de regeneración según el escenario, en lugar de imponer un porcentaje universal. | Hecho | rúbrica 2.0 por escenario; el BMS ya no promete un % fijo |

## 19. Aerodinámica, rodadura y daños — propuestas y verificaciones

| ID | Tipo | Tarea | Estado | Evidencia |
|---|---|---|---|---|
| SUB-19.01 | V | comprobar coherencia entre Cd, área frontal y CdA. | Hecho | tests/fisica.test.js SUB-19.01/19.02/19.03 |
| SUB-19.02 | V | probar que retirar una pieza revierta exactamente su contribución. | Hecho | tests/fisica.test.js SUB-19.01/19.02/19.03 |
| SUB-19.03 | V | comprobar que las opciones estéticas no alteren parámetros físicos sin explicación. | Hecho | tests/fisica.test.js SUB-19.01/19.02/19.03 |
| SUB-19.04 | P | distinguir valores aerodinámicos asignados de resultados de un cálculo de fluidos. | Hecho | CONCEPTOS_CARROCERIA «valor asignado (didáctico)» |
| SUB-19.05 | V | probar viento frontal, favorable y velocidad relativa cero. | Hecho | tests/fisica.test.js SUB-19.05 |
| SUB-19.06 | V | comprobar el efecto de la pendiente sobre fuerzas y energía. | Hecho | tests/fisica.test.js SUB-19.06/19.07 |
| SUB-19.07 | V | comprobar el efecto de la masa sobre aceleración y consumo. | Hecho | tests/fisica.test.js SUB-19.06/19.07 |
| SUB-19.08 | P | definir escenarios de daños reproducibles. | Hecho | tests/estado.test.js SUB-19.08 |
| SUB-19.09 | P | explicar qué consecuencias de daños son físicas y cuáles son reglas del juego. | Hecho | CONSECUENCIAS física/juego (diálogo del reto) |
| SUB-19.10 | V | comprobar que reparar restablezca únicamente las variables previstas. | Hecho | reparar() restablece solo lo previsto; tests/estado.test.js SUB-19.10 |

## 20. Diseño pedagógico y lecciones — mejorar lo existente

| ID | Tipo | Tarea | Estado | Evidencia |
|---|---|---|---|---|
| SUB-20.01 | P | formular un reto central de diseño con restricciones claras. | Hecho | RETO (pedagogia.js) en el botón 🎯 Reto |
| SUB-20.02 | P | declarar conocimientos previos de cada actividad. | Hecho | ACTIVIDADES.previos |
| SUB-20.03 | P | conectar las lecciones con experimentos concretos. | Hecho | cada actividad enlaza lección y experimento |
| SUB-20.04 | P | ofrecer una ruta introductoria y otra avanzada. | Hecho | RUTAS introductoria/avanzada |
| SUB-20.05 | P | permitir exploración sin confundirla con evaluación. | Hecho | MODOS exploración (no evalúa) / reto |
| SUB-20.06 | P | justificar los requisitos de par y velocidad del reto matemático. | Hecho | justificacionRequisitos (≈307 N, 86 N·m, 250 N·m con margen) |
| SUB-20.07 | P | pedir explicaciones y no solo ajustes exitosos de deslizadores. | Hecho | explicación obligatoria en M/S/T/A; e2e «fase M no se completa sin explicación» |
| SUB-20.08 | P | ofrecer retroalimentación conceptual tras respuestas incorrectas. | Hecho | retroalimentacion(); e2e «retroalimentación conceptual» |
| SUB-20.09 | P | incorporar una actividad de transferencia a condiciones diferentes. | Hecho | TRANSFERENCIA (ruta avanzada) |
| SUB-20.10 | V | comprobar que completar una fase represente evidencia del objetivo declarado. | Hecho | tests/evaluacion.test.js SUB-20.10 |

## 21. Evaluación y telemetría educativa — prioridad alta

| ID | Tipo | Tarea | Estado | Evidencia |
|---|---|---|---|---|
| SUB-21.01 | I | conectar los eventos con sesiones y actividades de STEAM. | Preparado · falta STEAM | eventos con sesión y actividad; tests/evaluacion.test.js; falta el destino real de STEAM |
| SUB-21.02 | I | distinguir telemetría física de evidencia educativa. | Hecho | tests/evaluacion.test.js SUB-21.02 |
| SUB-21.03 | P | registrar configuración, predicción y resultado de cada experimento. | Hecho | tests/evaluacion.test.js SUB-21.03 |
| SUB-21.04 | I | evitar duplicados al reenviar eventos. | Hecho | tests/api.test.js SUB-21.04 |
| SUB-21.05 | P | conservar evidencia suficiente para interpretar cada puntuación. | Hecho | tests/evaluacion.test.js SUB-21.05 |
| SUB-21.06 | P | justificar los pesos 20/20/25/20/15 de la rúbrica. | Parcial | justificación escrita en rubrics.json; falta firma del docente |
| SUB-21.07 | P | sustituir descriptores vagos por comportamientos observables. | Hecho | rubrics.json 2.0.0: evidencia observable por criterio |
| SUB-21.08 | P | separar diseño artístico de rendimiento aerodinámico. | Hecho | Arte lo califica el docente; tests/evaluacion.test.js SUB-21.08 |
| SUB-21.09 | P | evaluar explicaciones y decisiones mediante revisión docente. | Hecho | revisión docente de entregas y lecciones |
| SUB-21.10 | P | versionar rúbricas y distinguir evidencia insuficiente de desempeño bajo. | Hecho | versión 2.0.0 y nivel 0 = evidencia insuficiente; tests/evaluacion.test.js |

## 22. Gestión del conocimiento — ampliación compartida con STEAM

| ID | Tipo | Tarea | Estado | Evidencia |
|---|---|---|---|---|
| SUB-22.01 | P | incorporar una bitácora de decisiones del vehículo. | Hecho | bitácora (botón 📓) |
| SUB-22.02 | P | relacionar cada entrada con una configuración guardada. | Hecho | cada entrada guarda revisión y configuración |
| SUB-22.03 | P | registrar hipótesis antes de los experimentos. | Hecho | tipo «hipótesis» + predicción del laboratorio |
| SUB-22.04 | P | documentar resultados que contradicen la predicción. | Hecho | contradice() marca resultados contra la predicción |
| SUB-22.05 | P | convertir experiencias en lecciones aprendidas. | Hecho | lecciones desde la bitácora; tests/aprendizaje.test.js |
| SUB-22.06 | P | incluir condiciones y límites de aplicación de cada lección. | Hecho | campo «aplicabilidad» obligatorio; tests/aprendizaje.test.js SUB-22.06 |
| SUB-22.07 | P | permitir revisión y comentarios del docente. | Hecho | revisión docente de lecciones |
| SUB-22.08 | P | buscar experiencias por energía, transmisión, aerodinámica o control. | Hecho | búsqueda por tema; tests/aprendizaje.test.js SUB-22.08 |
| SUB-22.09 | P | registrar la reutilización por otros alumnos. | Hecho | «Me sirvió» registra uso por otros alumnos (servidor) |
| SUB-22.10 | P | conservar versiones cuando una conclusión se corrige. | Hecho | versiones de lección; tests/aprendizaje.test.js SUB-22.10 |

## 23. Interfaz, accesibilidad y rendimiento — propuestas y verificaciones

| ID | Tipo | Tarea | Estado | Evidencia |
|---|---|---|---|---|
| SUB-23.01 | V | comprobar navegación completa mediante teclado. | Parcial | foco visible, botones nativos y Tab; e2e usa teclado en el taller; falta una pasada completa solo con teclado por una persona |
| SUB-23.02 | V | comprobar foco y cierre de ventanas modales. | Hecho | abrirDialogo: foco atrapado, Esc, devuelve el foco; e2e «Esc cierra diálogo» |
| SUB-23.03 | V | comprobar legibilidad de textos y unidades. | Pendiente · requiere personas/equipo | revisión de legibilidad en los monitores del laboratorio |
| SUB-23.04 | V | evitar que estados dependan solo del color o del sonido. | Hecho | fases con ✓/🔒 y aria-label; estados de guardado con texto |
| SUB-23.05 | V | comprobar que ambos idiomas cubran mensajes y errores. | Hecho | tests/i18n.test.js (paridad es/en y claves usadas) |
| SUB-23.06 | P | permitir reducir animaciones y efectos visuales. | Hecho | prefers-reduced-motion |
| SUB-23.07 | V | medir carga inicial y memoria en equipos del laboratorio. | Pendiente · requiere personas/equipo | medir en los equipos del laboratorio |
| SUB-23.08 | P | ofrecer niveles de calidad gráfica. | Hecho | selector Calidad (escalado de resolución) |
| SUB-23.09 | V | comprobar mensajes y recuperación cuando falla un GLB. | Hecho | caja de sustitución + aviso si falla un GLB |
| SUB-23.10 | V | comprobar disposición de controles en pantallas pequeñas. | Parcial | reglas para ≤900 px; no se probó en tabletas reales |

## 24. Pruebas y aceptación — prioridad inmediata y continua

| ID | Tipo | Tarea | Estado | Evidencia |
|---|---|---|---|---|
| SUB-24.01 | C | crear una suite de pruebas propia del proyecto. | Hecho | tests/*.test.js: 80 pruebas, `npm test` |
| SUB-24.02 | P | añadir casos numéricos de referencia para energía y movimiento. | Hecho | tests/fisica.test.js «Recorrido de referencia» |
| SUB-24.03 | P | probar parámetros límite y ceros válidos. | Hecho | tests/fisica.test.js SUB-14.01/14.02, tests/estado.test.js RANGOS |
| SUB-24.04 | P | probar guardado y restauración de configuraciones. | Hecho | tests/estado.test.js, tests/guardado.test.js, e2e (recarga) |
| SUB-24.05 | P | probar montaje, desmontaje, daños y reparación. | Hecho | tests/estado.test.js (daños/reparación) + e2e (montar, quitar, deshacer) |
| SUB-24.06 | P | probar importaciones incompletas o incompatibles. | Hecho | tests/estado.test.js SUB-07.01–07.04 |
| SUB-24.07 | P | automatizar un recorrido de navegador desde lecciones hasta conducción. | Hecho | tools/e2e_navegador.py: lecciones → montaje → fase M → conducción → vista docente (25 comprobaciones) |
| SUB-24.08 | P | automatizar entrega y revisión usando cuentas de prueba. | Hecho | tests/api.test.js SUB-10.01–10.09 con cuentas de prueba |
| SUB-24.09 | P | ejecutar compilación y pruebas en cada cambio propuesto. | Parcial | .github/workflows/ci.yml (auditar + test + build); pendiente activarlo en el repositorio |
| SUB-24.10 | V | realizar una aceptación completa en equipos reales sin regresiones en los demás proyectos. | Pendiente · requiere personas/equipo | aceptación en equipos reales y regresión de los demás proyectos |

## Resumen

| Estado | Tareas |
|---|---|
| Hecho | 198 |
| Preparado · falta STEAM | 11 |
| Parcial | 22 |
| Decisión documentada | 5 |
| Pendiente · requiere personas/equipo | 4 |
| **Total** | **240** |

| Tipo | Hecho | Preparado · falta STEAM | Parcial | Decisión documentada | Pendiente · requiere personas/equipo |
|---|---|---|---|---|---|
| C | 8 | 0 | 0 | 0 | 0 |
| I | 47 | 9 | 2 | 4 | 0 |
| P | 80 | 0 | 8 | 1 | 0 |
| V | 63 | 2 | 12 | 0 | 4 |
