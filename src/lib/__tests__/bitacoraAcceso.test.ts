import { describe, expect, it } from "vitest";
import { construirRegistroAcceso, describirRegistroAcceso, fechaDeRegistroAcceso } from "../bitacoraAcceso";

describe("bitacoraAcceso", () => {
  it("construirRegistroAcceso quita los campos vacíos (Firestore rechaza undefined)", () => {
    const r = construirRegistroAcceso({
      clinicId: "c1", accion: "desactivo", actorUid: "u1", objetivoUid: "u2", objetivoNombre: "", rolNuevo: undefined, detalle: "  ".trim(),
    });
    expect(r).toEqual({ clinicId: "c1", accion: "desactivo", actorUid: "u1", objetivoUid: "u2" });
  });

  it("describe quién hizo qué y a quién", () => {
    expect(
      describirRegistroAcceso({ accion: "desactivo", actorUid: "u1", actorCorreo: "ana@x.mx", objetivoNombre: "Luis", objetivoCorreo: "luis@x.mx" })
    ).toBe("ana@x.mx desactivó el acceso de Luis (luis@x.mx)");
  });

  it("incluye el cambio de rol cuando lo hay", () => {
    expect(
      describirRegistroAcceso({ accion: "cambio_rol", actorUid: "u1", objetivoNombre: "Luis", rolAnterior: "Colaborador", rolNuevo: "Administrador" })
    ).toBe("u1 cambió el rol de Luis: Colaborador → Administrador");
  });

  it("el respaldo descargado no se aplica a nadie: dice quién lo bajó y qué incluyó", () => {
    expect(describirRegistroAcceso({ accion: "descargo_respaldo", actorUid: "u1", actorCorreo: "ana@x.mx", detalle: "solo datos" })).toBe(
      "ana@x.mx descargó un respaldo de la clínica — solo datos"
    );
    expect(describirRegistroAcceso({ accion: "descargo_respaldo", actorUid: "u1" })).toBe("u1 descargó un respaldo de la clínica");
  });

  it("sin datos del objetivo no truena", () => {
    expect(describirRegistroAcceso({ accion: "aprobo", actorUid: "u1" })).toBe("u1 aprobó el acceso de una persona");
  });

  it("fechaDeRegistroAcceso entiende Timestamp, ISO y Date; null si falta", () => {
    const d = new Date("2026-12-08T10:00:00Z");
    expect(fechaDeRegistroAcceso({ toDate: () => d })).toBe(d);
    expect(fechaDeRegistroAcceso("2026-12-08T10:00:00Z")?.getTime()).toBe(d.getTime());
    expect(fechaDeRegistroAcceso(d)).toBe(d);
    expect(fechaDeRegistroAcceso(null)).toBeNull();
    expect(fechaDeRegistroAcceso("no-es-fecha")).toBeNull();
  });
});
