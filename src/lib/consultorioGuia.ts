/** Validación del horario que se captura en «Configura tu consultorio» (Primeros pasos). Lógica pura. */

type Horas = { apertura: string; comidaInicio: string; comidaFin: string; cierre: string };

const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
const minutos = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));

/** null si el horario sirve; si no, qué corregir, en palabras de quien lo captura. La comida es opcional (las dos horas
 * vacías = sin pausa), pero no puede quedar a medias. */
export function validarHorarioGuia({ apertura, comidaInicio, comidaFin, cierre }: Horas): string | null {
  if (!HORA.test(apertura) || !HORA.test(cierre)) return "Escribe la hora de apertura y la de cierre.";
  if (minutos(apertura) >= minutos(cierre)) return "La apertura tiene que ser antes del cierre.";
  const hayInicio = comidaInicio !== "";
  const hayFin = comidaFin !== "";
  if (!hayInicio && !hayFin) return null;
  if (hayInicio !== hayFin) return "Completa las dos horas de la comida, o déjalas vacías si no haces pausa.";
  if (!HORA.test(comidaInicio) || !HORA.test(comidaFin)) return "Revisa las horas de la comida.";
  if (minutos(comidaInicio) >= minutos(comidaFin)) return "La comida tiene que empezar antes de terminar.";
  if (minutos(comidaInicio) < minutos(apertura) || minutos(comidaFin) > minutos(cierre)) {
    return "La comida tiene que quedar dentro del horario de atención.";
  }
  return null;
}
