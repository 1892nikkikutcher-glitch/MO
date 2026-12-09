import { describe, expect, it } from "vitest";
import {
  ACCIONES_OPCIONALES,
  TAREAS_PRINCIPALES,
  accionesOpcionalesParaRol,
  leerEstadoTutorial,
  proximaTarea,
  seleccionParaCita,
  tareasCompletadas,
  tareasParaRol,
  textoContador,
  type DatosTutorial,
} from "../tutorialInicio";

const vacio: DatosTutorial = {
  consultorioCapturado: false,
  hayPacientes: false,
  hayCitas: false,
  hayPresupuestos: false,
  hayPagos: false,
  hayOtroAdmin: false,
};

describe("tareas principales", () => {
  it("son tres y van en el orden que lleva a la primera cita", () => {
    expect(TAREAS_PRINCIPALES.map((t) => t.id)).toEqual(["consultorio", "paciente", "cita"]);
  });

  it("cada una dice qué hacer y tiene un botón", () => {
    for (const t of TAREAS_PRINCIPALES) {
      expect(t.titulo).toBeTruthy();
      expect(t.descripcion).toBeTruthy();
      expect(t.etiqueta).toBeTruthy();
    }
  });
});

describe("progreso: sale de los datos guardados, no de avanzar de pantalla", () => {
  it("una cuenta nueva empieza en 0 de 3 y la primera tarea es el consultorio", () => {
    expect(tareasCompletadas(vacio)).toBe(0);
    expect(textoContador(0)).toBe("0 de 3 tareas completadas");
    expect(proximaTarea(vacio)?.id).toBe("consultorio");
  });

  it("cada dato guardado cuenta una tarea", () => {
    expect(textoContador(tareasCompletadas({ ...vacio, consultorioCapturado: true }))).toBe("1 de 3 tareas completadas");
    const conPaciente = { ...vacio, consultorioCapturado: true, hayPacientes: true };
    expect(tareasCompletadas(conPaciente)).toBe(2);
    expect(proximaTarea(conPaciente)?.id).toBe("cita");
    const todo = { ...conPaciente, hayCitas: true };
    expect(tareasCompletadas(todo)).toBe(3);
    expect(proximaTarea(todo)).toBeNull();
  });

  it("una cuenta que ya tenía pacientes y citas los cuenta aunque nunca abriera la guía", () => {
    const existente = { ...vacio, hayPacientes: true, hayCitas: true };
    expect(tareasCompletadas(existente)).toBe(2);
    expect(proximaTarea(existente)?.id).toBe("consultorio");
  });

  it("el singular y el plural se escriben bien", () => {
    expect(textoContador(1, 1)).toBe("1 de 1 tarea completada");
    expect(textoContador(2, 2)).toBe("2 de 2 tareas completadas");
  });

  it("los datos de después de la primera cita no cuentan para el contador", () => {
    expect(tareasCompletadas({ ...vacio, hayPresupuestos: true, hayPagos: true })).toBe(0);
  });
});

describe("tareas por rol", () => {
  it("el administrador tiene las tres", () => {
    expect(tareasParaRol("admin")).toHaveLength(3);
  });

  it("los demás roles no configuran el consultorio (solo el administrador puede escribirlo): quedan dos", () => {
    for (const rol of ["colaborador", "odontologo"] as const) {
      expect(tareasParaRol(rol).map((t) => t.id)).toEqual(["paciente", "cita"]);
    }
    expect(textoContador(tareasCompletadas(vacio, tareasParaRol("colaborador")), tareasParaRol("colaborador").length)).toBe("0 de 2 tareas completadas");
  });
});

describe("acciones opcionales", () => {
  it("son las siete de después de la primera cita, y ninguna cuenta para el progreso", () => {
    expect(ACCIONES_OPCIONALES.map((a) => a.id)).toEqual([
      "recetas",
      "medicos",
      "equipo",
      "segundo-admin",
      "expediente",
      "presupuesto",
      "pago",
    ]);
  });

  it("el administrador ve todas; los demás no ven equipo, segundo administrador ni pagos", () => {
    expect(accionesOpcionalesParaRol("admin")).toHaveLength(7);
    const colaborador = accionesOpcionalesParaRol("colaborador").map((a) => a.id);
    expect(colaborador).not.toContain("equipo");
    expect(colaborador).not.toContain("segundo-admin");
    expect(colaborador).not.toContain("pago");
    expect(colaborador).toContain("expediente");
  });

  it("el cirujano dentista no ve lo administrativo (su menú no lo muestra)", () => {
    const dentista = accionesOpcionalesParaRol("odontologo").map((a) => a.id);
    expect(dentista).not.toContain("recetas");
    expect(dentista).toEqual(["medicos", "expediente", "presupuesto"]);
  });

  it("presupuesto y pago muestran palomita cuando ya hay datos", () => {
    const presupuesto = ACCIONES_OPCIONALES.find((a) => a.id === "presupuesto")!;
    expect(presupuesto.hecha?.(vacio)).toBe(false);
    expect(presupuesto.hecha?.({ ...vacio, hayPresupuestos: true })).toBe(true);
  });

  it("el segundo administrador lleva a Colaboradores y se marca hecho cuando ya hay otro administrador", () => {
    const segundo = ACCIONES_OPCIONALES.find((a) => a.id === "segundo-admin")!;
    expect(segundo.destino).toEqual({ tipo: "pagina", pagina: "administracion-colaboradores" });
    expect(segundo.hecha?.(vacio)).toBe(false);
    expect(segundo.hecha?.({ ...vacio, hayOtroAdmin: true })).toBe(true);
  });
});

describe("avance recordado", () => {
  it("sin nada guardado empieza desde el principio", () => {
    expect(leerEstadoTutorial(null)).toEqual({ visto: false });
  });

  it("lee lo guardado, incluidos el paciente y el médico de la guía", () => {
    expect(leerEstadoTutorial(JSON.stringify({ visto: true, pacienteId: "p1", medicoId: "m1" }))).toEqual({
      visto: true,
      pacienteId: "p1",
      medicoId: "m1",
    });
  });

  it("ignora el formato anterior (paso) y los datos dañados o raros", () => {
    expect(leerEstadoTutorial(JSON.stringify({ visto: true, paso: 3 }))).toEqual({ visto: true });
    expect(leerEstadoTutorial("{no es json")).toEqual({ visto: false });
    expect(leerEstadoTutorial(JSON.stringify({ visto: "sí", pacienteId: 7, medicoId: "  " }))).toEqual({ visto: false });
    expect(leerEstadoTutorial("null")).toEqual({ visto: false });
  });
});

describe("qué paciente y qué médico lleva la cita", () => {
  const pacientes = [{ id: "p1", medicoResponsableId: "m2" }, { id: "p2" }];

  it("el paciente registrado desde la guía llega elegido", () => {
    expect(seleccionParaCita({ visto: false, pacienteId: "p1" }, pacientes, [{ id: "m1" }, { id: "m2" }]).pacienteId).toBe("p1");
  });

  it("si el paciente guardado ya no existe, no se inventa otro", () => {
    expect(seleccionParaCita({ visto: false, pacienteId: "borrado" }, pacientes, []).pacienteId).toBeNull();
    expect(seleccionParaCita({ visto: false }, pacientes, []).pacienteId).toBeNull();
  });

  it("el médico elegido en la guía se conserva; si ya no existe, cae al responsable del paciente", () => {
    const medicos = [{ id: "m1" }, { id: "m2" }];
    expect(seleccionParaCita({ visto: false, pacienteId: "p1", medicoId: "m1" }, pacientes, medicos).recursoId).toBe("m1");
    expect(seleccionParaCita({ visto: false, pacienteId: "p1", medicoId: "borrado" }, pacientes, medicos).recursoId).toBe("m2");
  });

  it("con un solo médico se usa ese; con varios y ninguna elección, no se escoge por el usuario", () => {
    expect(seleccionParaCita({ visto: false, pacienteId: "p2" }, pacientes, [{ id: "m1" }]).recursoId).toBe("m1");
    expect(seleccionParaCita({ visto: false, pacienteId: "p2" }, pacientes, [{ id: "m1" }, { id: "m2" }]).recursoId).toBeNull();
  });
});
