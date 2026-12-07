// Diseño pedagógico (área 20: SUB-20.01–20.10). Datos y reglas puras; la interfaz los muestra en «Reto y ruta».

/** Reto central con restricciones claras (SUB-20.01). */
export const RETO = Object.freeze({
  titulo: 'Reto: recorrer 450 m en el campus con un carro solar seguro y eficiente',
  enunciado: 'Diseña, ensambla y configura el monoplaza para completar 450 m sin agotar la batería, explicando cada decisión con evidencia de tus experimentos.',
  restricciones: [
    'Masa total ≤ 300 kg con piloto',
    'Par en rueda ≥ 250 N·m para arrancar en una pendiente del 5 % (ver justificación)',
    'Velocidad teórica ≥ 70 km/h para mantener el ritmo del recorrido',
    'Ventana de la batería LiFePO4 entre 2,5 V y 3,65 V por celda',
    'Terminar con al menos 10 % de carga'
  ]
});

/**
 * Justificación de los requisitos del reto matemático (SUB-20.06).
 * 250 N·m: para arrancar en 5 % de pendiente con 300 kg: F = m·g·(sen θ + Crr) + m·a ≈ 300·9,81·(0,05 + 0,0035) + 300·0,5 ≈ 307 N;
 * en una rueda de 0,28 m → τ ≈ 86 N·m; con un margen ×3 por agarre parcial y aceleración de adelantamiento ≈ 250 N·m.
 * 70 km/h: velocidad de crucero objetivo en recta; por debajo, el recorrido de 450 m no se completa en el tiempo de la actividad.
 */
export function justificacionRequisitos({ masaKg = 300, pendiente = 0.05, crr = 0.0035, aceleracion = 0.5, radioM = 0.28, margen = 2.9 } = {}) {
  const fuerzaN = masaKg * 9.81 * (pendiente + crr) + masaKg * aceleracion;
  const parRuedaNm = fuerzaN * radioM;
  return { fuerzaN: Math.round(fuerzaN), parMinimoNm: Math.round(parRuedaNm), parConMargenNm: Math.round(parRuedaNm * margen), velocidadObjetivoKmh: 70 };
}

/** Conocimientos previos de cada actividad (SUB-20.02) y lección/experimento conectados (SUB-20.03). */
export const ACTIVIDADES = Object.freeze({
  M: { previos: ['Relación entre par, fuerza y radio', 'Conversión rpm → km/h', 'Despejar una ecuación lineal'], leccion: 'MOD-01', experimento: 'velocidad-maxima' },
  S: { previos: ['Potencia = energía / tiempo', 'Seno de un ángulo', 'Efecto de la temperatura en semiconductores'], leccion: 'MOD-02', experimento: 'solar' },
  E: { previos: ['Lectura de planos de montaje', 'Normas básicas de seguridad eléctrica'], leccion: 'MOD-03', experimento: 'recorrido' },
  T: { previos: ['Tensión, corriente y capacidad (Ah, kWh)', 'Energía cinética ½·m·v²'], leccion: 'MOD-04', lecciones: ['MOD-04', 'MOD-05'], experimento: 'frenada' },
  A: { previos: ['Arrastre aerodinámico Cd·A', 'Principios de composición visual'], leccion: 'MOD-06', experimento: 'recorrido' }
});

/** Ruta introductoria y avanzada (SUB-20.04). */
export const RUTAS = Object.freeze({
  introductoria: { nombre: 'Introductoria', descripcion: 'Valores guiados, una predicción por fase y explicación con apoyo de pistas.', prediccionesPorFase: 1, pistas: true, transferencia: false },
  avanzada: { nombre: 'Avanzada', descripcion: 'Sin pistas, dos predicciones por fase y actividad de transferencia a otras condiciones.', prediccionesPorFase: 2, pistas: false, transferencia: true }
});

/** Modo exploración: cambiar parámetros libremente sin generar evidencia ni calificación (SUB-20.05). */
export const MODOS = Object.freeze({ exploracion: { evalua: false, rotulo: 'Exploración libre (no cuenta para la evaluación)' }, reto: { evalua: true, rotulo: 'Reto evaluado' } });

/** Retroalimentación conceptual tras una respuesta incorrecta (SUB-20.08): explica el concepto, no solo la respuesta. */
export function retroalimentacion(pregunta, indiceElegido) {
  const correcta = pregunta.respuesta_correcta;
  if (indiceElegido === correcta) return { correcta: true, texto: `Correcto. ${pregunta.explicacion ?? ''}`.trim() };
  return { correcta: false, texto: `Aún no. Elegiste «${pregunta.opciones[indiceElegido] ?? '—'}». Concepto clave: ${pregunta.explicacion ?? 'revisa la lección asociada.'} Vuelve a la lección y prueba el experimento relacionado antes de responder de nuevo.` };
}

/** Exige una explicación además del ajuste de deslizadores (SUB-20.07). */
export const explicacionSuficiente = (texto) => String(texto ?? '').trim().length >= 40;

/** Actividad de transferencia a condiciones diferentes (SUB-20.09). */
export const TRANSFERENCIA = Object.freeze([
  { id: 'viento-frente', condiciones: { vientoMs: 6, sombra: 1, pendienteRad: 0 }, pregunta: 'Con 6 m/s de viento de frente, ¿cambiarías la relación de transmisión? Predice la nueva velocidad máxima y compruébalo.' },
  { id: 'nublado', condiciones: { vientoMs: 0, sombra: 0.3, pendienteRad: 0 }, pregunta: 'Con el cielo 70 % cubierto, ¿cuánta energía solar pierdes en el recorrido? Predice y mide.' },
  { id: 'cuesta', condiciones: { vientoMs: 0, sombra: 1, pendienteRad: 0.05 }, pregunta: 'En una cuesta del 5 %, ¿se cumple el requisito de par? Justifica con la curva par–velocidad.' }
]);
