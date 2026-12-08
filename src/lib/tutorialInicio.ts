/** Tutorial de primeros pasos: lo que se le enseña a quien entra por primera vez, en el orden en que conviene hacerlo
 * (consultorio → primer paciente → primera cita → presupuesto → cobro). Lógica pura: los pasos, cuáles ve
 * cada rol, cuáles ya están hechos según los datos de la clínica y cómo se recuerda el avance. */

import type { RolClinica } from "./patientData";
import { moduloVisibleParaRol } from "./permisosRol";

/** Lo que se sabe de la clínica para marcar un paso como hecho. */
export type DatosTutorial = {
  consultorioCapturado: boolean;
  hayPacientes: boolean;
  hayCitas: boolean;
  hayPresupuestos: boolean;
  hayPagos: boolean;
};

/** A dónde lleva el botón "Hacerlo ahora" de un paso. */
export type DestinoTutorial =
  | { tipo: "pagina"; pagina: string }
  | { tipo: "nuevo-paciente" }
  | { tipo: "guia-primer-paciente" }
  | { tipo: "registrar-pago" };

export type PasoTutorial = {
  id: string;
  titulo: string;
  /** Qué es y para qué sirve, en una o dos frases. */
  que: string;
  /** Cómo se hace, paso por paso. */
  como: string[];
  accion?: { etiqueta: string; destino: DestinoTutorial };
  /** Id del módulo del menú: si el rol no lo ve, el paso no se muestra. */
  modulo?: string;
  /** Solo para el administrador (finanzas y equipo). */
  soloAdmin?: boolean;
  /** Si los datos de la clínica ya cubren este paso. Sin esto, el paso es solo informativo. */
  hecho?: (datos: DatosTutorial) => boolean;
};

export const PASOS_TUTORIAL: PasoTutorial[] = [
  {
    id: "consultorio",
    titulo: "Los datos de tu consultorio",
    que: "Tu nombre y el de tu consultorio salen en la barra de arriba, en los recibos y en los mensajes a tus pacientes.",
    como: [
      "Abre Administración → Consultorio.",
      "Escribe el nombre, el teléfono y la dirección, y presiona Guardar.",
    ],
    accion: { etiqueta: "Abrir Consultorio", destino: { tipo: "pagina", pagina: "administracion-consultorio" } },
    modulo: "administracion",
    hecho: (d) => d.consultorioCapturado,
  },
  {
    id: "paciente",
    titulo: "Da de alta a tu primer paciente",
    que: "Cada paciente tiene su expediente: datos, historia clínica, citas, presupuestos y pagos en un solo lugar.",
    como: [
      "Escribe su nombre y su celular; el celular sirve para sus recordatorios por WhatsApp.",
      "¿Ya tienes una lista en Excel? Usa «Importar Pacientes» en Pacientes.",
    ],
    accion: { etiqueta: "Empezar con mi primer paciente", destino: { tipo: "guia-primer-paciente" } },
    hecho: (d) => d.hayPacientes,
  },
  {
    id: "cita",
    titulo: "Agenda su primera cita",
    que: "La agenda evita empalmes de horario y manda la confirmación por WhatsApp.",
    como: [
      "Abre Agenda y haz clic en un espacio vacío, o presiona «Nueva Cita».",
      "Elige al paciente, al médico y la hora, y guarda. Si aún no hay médicos, agrégalos en el cuadro «Recursos» de la Agenda.",
    ],
    accion: { etiqueta: "Abrir Agenda", destino: { tipo: "pagina", pagina: "agenda" } },
    hecho: (d) => d.hayCitas,
  },
  {
    id: "expediente",
    titulo: "Su primer presupuesto",
    que: "Haz clic en el nombre del paciente en Pacientes: arriba están las pestañas de su expediente.",
    como: [
      "En «Plan de Tratamiento y Presupuesto» agrega los tratamientos con sus precios.",
      "En «Historia Clínica» anota sus antecedentes y alergias.",
    ],
    accion: { etiqueta: "Abrir Pacientes", destino: { tipo: "pagina", pagina: "pacientes" } },
    hecho: (d) => d.hayPresupuestos,
  },
  {
    id: "pago",
    titulo: "Cobra y registra el pago",
    que: "Cada pago baja el saldo del presupuesto y alimenta tus finanzas.",
    como: [
      "Presiona «Registrar Pago» arriba y elige al paciente.",
      "Marca el tratamiento que se paga, elige la forma de pago y guarda.",
    ],
    accion: { etiqueta: "Registrar pago", destino: { tipo: "registrar-pago" } },
    soloAdmin: true,
    hecho: (d) => d.hayPagos,
  },
];

/** Los pasos que le corresponden a un rol: sin el cobro si no es administrador, y sin lo que su menú no muestra. */
export function pasosParaRol(rol: RolClinica | null | undefined): PasoTutorial[] {
  return PASOS_TUTORIAL.filter((p) => {
    if (p.soloAdmin && rol !== "admin") return false;
    if (p.modulo && !moduloVisibleParaRol(rol, p.modulo)) return false;
    return true;
  });
}

export function pasoEstaHecho(paso: PasoTutorial, datos: DatosTutorial): boolean {
  return paso.hecho ? paso.hecho(datos) : false;
}

/** Cuántos pasos con comprobación ya están hechos, de cuántos se pueden comprobar. */
export function avanceTutorial(pasos: PasoTutorial[], datos: DatosTutorial): { hechos: number; total: number } {
  const comprobables = pasos.filter((p) => p.hecho);
  return { hechos: comprobables.filter((p) => pasoEstaHecho(p, datos)).length, total: comprobables.length };
}

// ---------- Avance recordado ----------

export type EstadoTutorial = {
  /** Ya lo terminó u omitió: no vuelve a salir solo. */
  visto: boolean;
  /** Paso en que iba (índice), para seguir donde se quedó. */
  paso: number;
};

export const claveTutorial = (uid: string) => `tutorialInicio:${uid}`;

/** Lee lo guardado sin reventar con datos viejos, vacíos o dañados. */
export function leerEstadoTutorial(crudo: string | null): EstadoTutorial {
  if (!crudo) return { visto: false, paso: 0 };
  try {
    const x = JSON.parse(crudo) as Partial<EstadoTutorial> | null;
    return {
      visto: x?.visto === true,
      paso: typeof x?.paso === "number" && Number.isInteger(x.paso) && x.paso >= 0 ? x.paso : 0,
    };
  } catch {
    return { visto: false, paso: 0 };
  }
}
