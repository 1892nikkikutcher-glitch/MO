import { describe, expect, it } from "vitest";
import {
  descripcionRolClinica,
  etiquetaRolClinica,
  hayOtroAdministrador,
  moduloVisibleParaRol,
  puedeEliminarConRol,
} from "../permisosRol";

describe("hayOtroAdministrador", () => {
  const yo = { uid: "yo", role: "admin" as const, status: "active" };

  it("con un solo administrador (yo) no hay otro", () => {
    expect(hayOtroAdministrador([], "yo")).toBe(false);
    expect(hayOtroAdministrador([yo], "yo")).toBe(false);
  });

  it("otro administrador activo cuenta", () => {
    expect(hayOtroAdministrador([yo, { uid: "socio", role: "admin", status: "active" }], "yo")).toBe(true);
  });

  it("los demás roles, los inactivos y los pendientes no cuentan", () => {
    const miembros = [
      yo,
      { uid: "a", role: "colaborador" as const, status: "active" },
      { uid: "b", role: "odontologo" as const, status: "active" },
      { uid: "c", role: "admin" as const, status: "inactivo" },
      { uid: "d", role: "admin" as const, status: "pendiente" },
    ];
    expect(hayOtroAdministrador(miembros, "yo")).toBe(false);
  });
});

describe("permisosRol", () => {
  it("solo el administrador puede eliminar: ni el colaborador ni el Cirujano dentista", () => {
    expect(puedeEliminarConRol("odontologo")).toBe(false);
    expect(puedeEliminarConRol("colaborador")).toBe(false);
    expect(puedeEliminarConRol("admin")).toBe(true);
    expect(puedeEliminarConRol(null)).toBe(true); // aún sin rol: mandan las reglas del servidor
  });

  it("cada rol tiene nombre y descripción en español", () => {
    expect(etiquetaRolClinica.odontologo).toBe("Cirujano dentista");
    for (const rol of ["admin", "colaborador", "odontologo"] as const) {
      expect(etiquetaRolClinica[rol].length).toBeGreaterThan(3);
      expect(descripcionRolClinica[rol].length).toBeGreaterThan(20);
    }
  });
});

describe("moduloVisibleParaRol", () => {
  it("el Cirujano dentista ve lo clínico y no lo administrativo ni financiero", () => {
    for (const id of ["inicio", "pacientes", "agenda", "recetas", "proveedores", "mo-conecta", "documentos", "educacion", "membresias", "contrasena"]) {
      expect(moduloVisibleParaRol("odontologo", id)).toBe(true);
    }
    for (const id of ["reportes", "reportes-pagos", "reportes-corte-caja", "administracion", "administracion-colaboradores", "gastos", "contabilidad", "planes", "asistencia", "rpbi", "regulacion-sanitaria"]) {
      expect(moduloVisibleParaRol("odontologo", id)).toBe(false);
    }
  });

  it("el administrador y el colaborador ven todo, como siempre", () => {
    for (const rol of ["admin", "colaborador"] as const) {
      expect(moduloVisibleParaRol(rol, "reportes-pagos")).toBe(true);
      expect(moduloVisibleParaRol(rol, "administracion")).toBe(true);
    }
    expect(moduloVisibleParaRol(null, "reportes")).toBe(true);
  });
});

describe("especialista externo", () => {
  it("tiene nombre y descripción propios", () => {
    expect(etiquetaRolClinica.especialista).toBe("Especialista externo");
    expect(descripcionRolClinica.especialista).toMatch(/casos que le asignes/);
  });

  it("solo ve Inicio y Pacientes en el menú, nada de agenda, finanzas ni administración", () => {
    expect(moduloVisibleParaRol("especialista", "inicio")).toBe(true);
    expect(moduloVisibleParaRol("especialista", "pacientes")).toBe(true);
    for (const id of ["agenda", "recetas", "reportes", "reportes-pagos", "administracion", "administracion-colaboradores", "cashback", "gastos", "mo-conecta"]) {
      expect(moduloVisibleParaRol("especialista", id)).toBe(false);
    }
  });

  it("no puede eliminar", () => {
    expect(puedeEliminarConRol("especialista")).toBe(false);
  });
});
