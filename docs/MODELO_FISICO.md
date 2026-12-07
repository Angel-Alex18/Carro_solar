# Modelo físico — supuestos, unidades y límites

`sim-physics.js` es un **modelo didáctico**: sirve para comparar decisiones (relación de transmisión, BMS, carrocería…)
en igualdad de condiciones, no para dimensionar un vehículo real (SUB-14.09, 16.10).

## Integración numérica (SUB-14.03–14.05)
- `avanzar(dt)` divide el tiempo real en **subpasos fijos de 1/120 s** (Euler semi-implícito). Las pausas del navegador se recortan a 0,25 s.
- Los experimentos del laboratorio (`src/core/experimentos.js`) usan siempre el mismo paso y la misma secuencia de entradas: son comparables entre sí y entre equipos.
- Entradas no finitas (NaN, ±∞) se rechazan; los ceros son válidos (SUB-14.01, 14.02).
- La aleatoriedad que afecta resultados (daños) usa un generador con semilla (`src/core/danos.js`); la aleatoriedad visual (partículas) no influye en la física (SUB-14.10).

## Unidades intercambiadas (SUB-14.08)
`UNIDADES_TELEMETRIA` (exportado por `sim-physics.js`) declara la unidad de cada magnitud: velocidades en m/s internamente y km/h en pantalla,
potencias en W, energía en Wh, par en N·m, régimen en rpm, tensión en V, corriente en A, SoC en %, ángulos en rad (internos) y grados (controles).
El CSV exportado incluye estas unidades y la versión del modelo.

## Dinámica longitudinal
F_tracción − F_aero − F_rodadura − F_pendiente = m_ef · a

| Parámetro | Valor | Nota |
|---|---|---|
| Masa base (sin piezas) | 65 kg | piloto + elementos no modelados; cada pieza suma su masa |
| Radio de rueda | 0,28 m | |
| C_rr | 0,0035 | neumático de baja resistencia (orden de magnitud de vehículos solares de competición) |
| Densidad del aire | 1,204 kg/m³ | 20 °C, nivel del mar |
| Pendiente | ±0,35 rad máx. | F = m·g·sen θ; la energía potencial aparece en el balance |
| Inercias | rueda 0,18 kg·m², rotor 0,016 kg·m² | masa equivalente = m + ΣI/r² + I_rotor·G²/r² (SUB-17.06) |

### Aerodinámica (SUB-19.01–19.05)
- C_d·A = C_d × A. Cada pieza declara ΔC_d y ΔA; retirarla revierte exactamente su aporte.
- El concepto de carrocería aplica un **factor** sobre el C_d·A de las piezas (competición 0,105 · catamarán 0,119 · alta carga 0,145 de referencia).
  Son **valores asignados con fin didáctico**, no resultados de una simulación de fluidos (SUB-19.04). El color no modifica la física.
- Velocidad relativa del aire = v + viento de frente (negativo = a favor); con velocidad relativa cero no hay arrastre.

## Motor y transmisión (SUB-17.01–17.09)
| Parámetro | Valor |
|---|---|
| Par máximo | 82 N·m (en el eje del motor) |
| Potencia máxima | 4 kW |
| Régimen máximo | 4800 rpm (limitador: sin par por encima) |
| Relación por defecto | 4,2 : 1 (rango 2–8) |
| Rendimiento transmisión / inversor | 0,96 / 0,96 (una sola vez cada uno) |

- Por debajo de la velocidad base el par está limitado; por encima, la potencia: P = τ·ω ≤ P_máx en toda la curva.
- **Velocidad teórica** = régimen máximo / relación × 2πr. **Velocidad alcanzable** = donde la fuerza disponible iguala a la resistencia.
  La diferencia es el objetivo de la actividad de la fase M (SUB-17.03, 17.04).

## Energía solar (SUB-15.01–15.10)
- Irradiancia directa sobre panel horizontal: G_dir · sen(elevación solar). Difusa: 140 W/m² isotrópica. Reflejada (albedo) pequeña.
  En la fase S el ángulo es la **elevación** del sol sobre el horizonte (0° = horizonte, 90° = cenit).
- Área 4 m², eficiencia de celda 23,8 % (monocristalino de alta eficiencia), MPPT 97 %, suciedad 0,98.
- Temperatura: η(T) = η₂₅ · (1 − 0,0036 · (T_celda − 25)) — coeficiente típico de silicio monocristalino (≈ −0,36 %/°C); NOCT 45 °C.
- Sombra: factor entre 0 y 1 que multiplica la directa. Sin paneles montados o con irradiancia 0 no hay generación directa.
- La fórmula de la fase S y la del motor son la misma (prueba `SUB-15.03`).

## Batería y BMS (SUB-16.01–16.10)
| Parámetro | Valor |
|---|---|
| Química | LiFePO4 (LFP) |
| Celdas en serie | 30 → 96 V nominales (3,2 V/celda) |
| Capacidad | 54,2 Ah ≈ 5,2 kWh |
| Límites de la química | 2,5 – 3,65 V por celda |
| BMS por defecto | carga hasta 3,6 V; descarga hasta 2,7 V |
| Resistencia interna | 0,065 Ω (pack), con variación por temperatura |

- **Curva de tensión (OCV)**: V_celda = 3,02 + 0,36·SoC, con caída exponencial por debajo del 15 % y subida por encima del 85 %, limitada a [2,5 V, V_máx BMS].
  Es **más inclinada que una LFP real** (cuya meseta está en ~3,2–3,3 V) para que el alumno vea el SoC reflejado en la tensión. No usar para estimar SoC en hardware.
- SoC limitado a [0, 100]. Protecciones mostradas en pantalla: batería agotada (sin par), subtensión (limita descarga), sobretensión/llena (sin regeneración; frena la fricción), sin batería instalada.
- El umbral inferior debe ser menor que el superior (si no, el ajuste se rechaza con un mensaje).
- **Los valores del BMS son didácticos**: un BMS real añade límites de corriente por temperatura, balanceo y homologación.

## Frenado y regeneración (SUB-18.01–18.10)
- Freno normal: la fracción «regeneración» (0–90 %) de la fuerza de frenado pedida la intenta dar el motor como generador;
  lo que no puede (par máximo × relación, potencia 2,8 kW, corriente de carga de la batería, SoC ≥ 98 %, velocidad < 1 m/s) lo completa la fricción.
- Freno de emergencia (Espacio): solo fricción, máxima deceleración.
- Rendimiento de la cadena regenerativa: 0,74. Nunca se recupera más energía que la cinética disponible.
- **Porcentaje recuperado = energía regenerada / energía de tracción del mismo recorrido** (denominador declarado). Depende del recorrido:
  en una frenada suave desde 60 km/h ronda 35–60 %; en un recorrido con pocas frenadas es bajo. La rúbrica pide justificar el objetivo según el escenario, no un porcentaje universal.

## Daños (SUB-19.08–19.10)
- Daño = f(velocidad de impacto) a partir de 8 km/h; piezas desprendibles elegidas con un generador con semilla (escenario reproducible).
- Consecuencia **física**: una pieza desprendida deja de aportar masa, C_d·A o función (sin ruedas, el carro no avanza).
  Consecuencia de **juego**: la integridad (%) y la reparación en el taller.
- Reparar restablece montaje, integridad, posición y SoC de taller; **no** cambia la configuración ni borra resultados (se guardan antes).

## Fuentes de los coeficientes
Valores típicos de hojas de datos y literatura divulgativa de vehículos solares de competición (World Solar Challenge), redondeados con fin didáctico.
Deben contrastarse con las referencias del curso antes de usarlos fuera del simulador. La lista de supuestos está también en `QUIMICA_LFP.fuente` y en los comentarios de `sim-physics.js`.

## Casos numéricos de referencia (SUB-24.02)
`tests/fisica.test.js` fija un recorrido de referencia (configuración por defecto, aceleración a fondo 20 s): velocidad, distancia, SoC y energías deben mantenerse dentro de tolerancias. Si un cambio del modelo los mueve, la prueba lo hace visible.
