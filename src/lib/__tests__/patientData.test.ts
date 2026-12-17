import { describe, expect, it } from "vitest";
import {
  identidadDoctorDe,
  computeTratamientosPendientes,
  diasRestantesDePrueba,
  DURACION_PRUEBA_DIAS,
  pruebaVencida,
  type DevolucionPago,
  type Pago,
  type Recurso,
  type SavedBudget,
} from "../patientData";

// Fecha LOCAL (nunca .toISOString(), que da la fecha en UTC) — coincide con
// cómo diasRestantesDePrueba interpreta el string (`${fecha}T00:00:00`,
// hora local) y con cómo el resto de la app ya genera estas fechas
// (ej. hoyIso() en ReporteCorteCaja.tsx).
function haceNDias(n: number): string {
  const fecha = new Date();
  fecha.setDate(fecha.getDate() - n);
  return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, "0")}-${String(fecha.getDate()).padStart(2, "0")}`;
}

describe("diasRestantesDePrueba", () => {
  it("recién iniciada, quedan los 14 días completos (redondeado hacia arriba)", () => {
    expect(diasRestantesDePrueba(haceNDias(0))).toBe(DURACION_PRUEBA_DIAS);
  });

  it("a la mitad, quedan aproximadamente la mitad de los días", () => {
    expect(diasRestantesDePrueba(haceNDias(7))).toBe(7);
  });

  it("justo el día 14, ya no queda ningún día (vencida)", () => {
    expect(diasRestantesDePrueba(haceNDias(DURACION_PRUEBA_DIAS))).toBeLessThanOrEqual(0);
  });

  it("mucho después de vencida, el número sigue siendo negativo (nunca se congela en 0)", () => {
    expect(diasRestantesDePrueba(haceNDias(30))).toBeLessThan(0);
  });

  it("sin pruebaIniciadaEl (dato faltante), nunca se asume vencida — se da el beneficio de la duda", () => {
    expect(diasRestantesDePrueba(undefined)).toBe(DURACION_PRUEBA_DIAS);
  });

  it("una fecha con formato inválido tampoco se asume vencida", () => {
    expect(diasRestantesDePrueba("no-es-una-fecha")).toBe(DURACION_PRUEBA_DIAS);
  });
});

describe("pruebaVencida", () => {
  it("false mientras sigan quedando días de prueba", () => {
    expect(pruebaVencida({ planActivo: "prueba", pruebaIniciadaEl: haceNDias(1) })).toBe(false);
  });

  it("true una vez que los 14 días ya se cumplieron", () => {
    expect(pruebaVencida({ planActivo: "prueba", pruebaIniciadaEl: haceNDias(20) })).toBe(true);
  });

  it("nunca es 'vencida' si el plan activo ya es de pago, sin importar cuánto tiempo pasó", () => {
    expect(pruebaVencida({ planActivo: "consultorio", pruebaIniciadaEl: haceNDias(365) })).toBe(false);
    expect(pruebaVencida({ planActivo: "clinicas", pruebaIniciadaEl: haceNDias(365) })).toBe(false);
  });
});

const presupuesto: SavedBudget = {
  id: "pres-1",
  folio: "F-1",
  fecha: "01/06/2026",
  medico: "Dra. López",
  tipoDePrecio: "Consultorio",
  especialidad: "Odontología General",
  diagnostico: "",
  items: [
    { id: "trat-A", procedure: "Endodoncia OD 36", price: 500, teeth: [36], note: "" },
    { id: "trat-B", procedure: "Corona OD 36", price: 2500, teeth: [36], note: "" },
  ],
  total: 3000,
};

const pago: Pago = {
  id: "pago-1",
  fecha: "01/06/2026",
  medico: "Dra. López",
  formaPago: "Efectivo",
  lineas: [
    { id: "linea-A", tratamientoId: "trat-A", folio: "F-1", label: "Endodoncia OD 36", monto: 500 },
    { id: "linea-B", tratamientoId: "trat-B", folio: "F-1", label: "Corona OD 36", monto: 2500 },
  ],
  total: 3000,
  facturar: false,
  firma: null,
};

function devolucion(overrides: Partial<DevolucionPago> = {}): DevolucionPago {
  return {
    id: "dev-1",
    patientId: "pac-1",
    pagoOrigenId: "pago-1",
    tipo: "parcial",
    monto: 500,
    moneda: "MXN",
    metodo: "efectivo",
    motivo: "procedimiento_no_realizado",
    itemsAfectados: [{ lineaPagoId: "linea-A", tratamientoId: "trat-A", folio: "F-1", label: "Endodoncia OD 36", montoDevuelto: 500, efectoTratamiento: "referido" }],
    registradoPorUid: "uid-1",
    estado: "completada",
    creadoEn: "2026-06-15T10:00:00.000Z",
    completadoEn: "2026-06-15T10:00:00.000Z",
    ...overrides,
  };
}

describe("computeTratamientosPendientes — regresión sin devoluciones", () => {
  it("se comporta exactamente igual que antes cuando no hay devoluciones", () => {
    const pendientes = computeTratamientosPendientes([presupuesto], [pago]);
    expect(pendientes).toEqual([]);
  });

  it("un presupuesto aceptado sin pagos muestra el pendiente completo", () => {
    const pendientes = computeTratamientosPendientes([{ ...presupuesto, estado: "aceptado" }], []);
    expect(pendientes.find((t) => t.id === "trat-A")?.pendiente).toBe(500);
    expect(pendientes.find((t) => t.id === "trat-B")?.pendiente).toBe(2500);
  });
});

describe("computeTratamientosPendientes — con devoluciones", () => {
  it("efectoTratamiento 'continua' por renglón reabre saldo de ESE tratamiento", () => {
    const pendientes = computeTratamientosPendientes([presupuesto], [pago], [devolucion({ itemsAfectados: [{ lineaPagoId: "linea-A", tratamientoId: "trat-A", folio: "F-1", label: "A", montoDevuelto: 500, efectoTratamiento: "continua" }] })]);
    const tratA = pendientes.find((t) => t.id === "trat-A");
    expect(tratA?.pendiente).toBe(500);
    expect(pendientes.find((t) => t.id === "trat-B")).toBeUndefined();
  });

  it("'solo_financiero' (sin cambio clínico) reabre el saldo del cargo salvo que el motivo sea una bonificación", () => {
    const item = { lineaPagoId: "linea-A", tratamientoId: "trat-A", folio: "F-1", label: "A", montoDevuelto: 500, efectoTratamiento: "solo_financiero" as const };
    const sinBonificacion = computeTratamientosPendientes([presupuesto], [pago], [devolucion({ motivo: "otro", itemsAfectados: [item] })]);
    expect(sinBonificacion.find((t) => t.id === "trat-A")?.pendiente).toBe(500);
    expect(computeTratamientosPendientes([presupuesto], [pago], [devolucion({ motivo: "cortesia_bonificacion", itemsAfectados: [item] })])).toEqual([]);
  });

  it.each(["cancelado", "referido", "pendiente"] as const)(
    "efectoTratamiento '%s' nunca genera una cuenta por cobrar automática",
    (efecto) => {
      const pendientes = computeTratamientosPendientes(
        [presupuesto],
        [pago],
        [devolucion({ itemsAfectados: [{ lineaPagoId: "linea-A", tratamientoId: "trat-A", folio: "F-1", label: "A", montoDevuelto: 500, efectoTratamiento: efecto }] })]
      );
      expect(pendientes).toEqual([]);
    }
  );

  it("una devolución con estado distinto de 'completada' se ignora, aunque tenga items 'continua'", () => {
    const pendientes = computeTratamientosPendientes(
      [presupuesto],
      [pago],
      [devolucion({ estado: "borrador", itemsAfectados: [{ lineaPagoId: "linea-A", tratamientoId: "trat-A", folio: "F-1", label: "A", montoDevuelto: 500, efectoTratamiento: "continua" }] })]
    );
    expect(pendientes).toEqual([]);
  });

  it("una devolución puede tener renglones mixtos — solo el 'continua' reabre saldo", () => {
    const dev = devolucion({
      monto: 3000,
      tipo: "total",
      itemsAfectados: [
        { lineaPagoId: "linea-A", tratamientoId: "trat-A", folio: "F-1", label: "A", montoDevuelto: 500, efectoTratamiento: "referido" },
        { lineaPagoId: "linea-B", tratamientoId: "trat-B", folio: "F-1", label: "B", montoDevuelto: 2500, efectoTratamiento: "continua" },
      ],
    });
    const pendientes = computeTratamientosPendientes([presupuesto], [pago], [dev]);
    expect(pendientes.find((t) => t.id === "trat-A")).toBeUndefined();
    expect(pendientes.find((t) => t.id === "trat-B")?.pendiente).toBe(2500);
  });
});

describe("identidadDoctorDe", () => {
  const recursosIdentidad: Pick<
    Recurso,
    "nombre" | "tipo" | "cedulaProfesional" | "especialidad" | "correo" | "telefono" | "escuelaEgreso" | "logoEscuelaUrl" | "firmaDigitalUrl"
  >[] = [
    {
      nombre: "Dr. Enrique Gómez Salas",
      tipo: "medico",
      cedulaProfesional: "2222222",
      especialidad: "Endodoncia",
      correo: "enrique@clinica.mx",
      telefono: "5551234567",
      escuelaEgreso: "UNAM",
      logoEscuelaUrl: "https://ejemplo.com/unam.png",
      firmaDigitalUrl: "https://ejemplo.com/firma-enrique.png",
    },
    {
      nombre: "Dra. Ana Paola Ríos Cervantes",
      tipo: "medico",
      cedulaProfesional: "3333333",
      // el resto de los campos nunca se capturó — deben resolver a "" cada uno por separado, no "todo o nada"
    },
    { nombre: "Sillón 1", tipo: "unidad", cedulaProfesional: "9999999", especialidad: "no debería usarse" },
  ];

  it("un médico con todo capturado: devuelve los 7 campos de identidad, no solo la cédula", () => {
    expect(identidadDoctorDe("Dr. Enrique Gómez Salas", recursosIdentidad)).toEqual({
      cedulaProfesional: "2222222",
      especialidad: "Endodoncia",
      correo: "enrique@clinica.mx",
      telefono: "5551234567",
      escuelaEgreso: "UNAM",
      logoEscuelaUrl: "https://ejemplo.com/unam.png",
      firmaDigitalUrl: "https://ejemplo.com/firma-enrique.png",
    });
  });

  it("un médico con solo algunos campos capturados: cada campo se resuelve independiente, nunca todo o nada", () => {
    const identidad = identidadDoctorDe("Dra. Ana Paola Ríos Cervantes", recursosIdentidad);
    expect(identidad.cedulaProfesional).toBe("3333333");
    expect(identidad.especialidad).toBe("");
    expect(identidad.correo).toBe("");
  });

  it("un nombre que no corresponde a ningún médico: los 7 campos vacíos, nunca inventa nada", () => {
    expect(identidadDoctorDe("Dr. Alguien Más", recursosIdentidad)).toEqual({
      cedulaProfesional: "",
      especialidad: "",
      correo: "",
      telefono: "",
      escuelaEgreso: "",
      logoEscuelaUrl: "",
      firmaDigitalUrl: "",
    });
  });

  it("un recurso tipo 'unidad' con el mismo nombre nunca presta su identidad", () => {
    expect(identidadDoctorDe("Sillón 1", recursosIdentidad).especialidad).toBe("");
  });

  it("dos médicos distintos nunca se mezclan entre sí", () => {
    const enrique = identidadDoctorDe("Dr. Enrique Gómez Salas", recursosIdentidad);
    const ana = identidadDoctorDe("Dra. Ana Paola Ríos Cervantes", recursosIdentidad);
    expect(enrique.cedulaProfesional).not.toBe(ana.cedulaProfesional);
    expect(enrique.especialidad).not.toBe(ana.especialidad);
  });
});

describe("prueba gratuita de quien ya usaba MO antes de que empezara el cobro", () => {
  const INICIO = "2026-10-27";

  it("sin fecha de cobro, la cuenta sigue siendo la de siempre", () => {
    expect(pruebaVencida({ planActivo: "prueba", pruebaIniciadaEl: "2026-01-01" })).toBe(true);
  });

  it("con fecha de cobro, una clínica antigua cuenta sus 14 días desde ese día y no amanece bloqueada", () => {
    const hoy = new Date();
    const fin = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
    const inicio = `${fin.getFullYear()}-${String(fin.getMonth() + 1).padStart(2, "0")}-${String(fin.getDate()).padStart(2, "0")}`;
    expect(pruebaVencida({ planActivo: "prueba", pruebaIniciadaEl: "2026-01-01" }, inicio)).toBe(false);
    expect(diasRestantesDePrueba("2026-01-01", inicio)).toBe(DURACION_PRUEBA_DIAS);
  });

  it("una clínica nueva (registrada después del inicio del cobro) cuenta desde su propio día", () => {
    expect(diasRestantesDePrueba(haceNDias(3), "2020-01-01")).toBe(DURACION_PRUEBA_DIAS - 3);
    expect(pruebaVencida({ planActivo: "prueba", pruebaIniciadaEl: haceNDias(20) }, "2020-01-01")).toBe(true);
  });

  it("una clínica con plan pagado nunca se marca vencida", () => {
    expect(pruebaVencida({ planActivo: "consultorio", pruebaIniciadaEl: "2026-01-01" }, INICIO)).toBe(false);
  });
});

describe("formatCurrencyEntero", () => {
  it("sube al siguiente peso y no muestra centavos", async () => {
    const { formatCurrencyEntero } = await import("../patientData");
    expect(formatCurrencyEntero(5.7)).toBe("$6");
    expect(formatCurrencyEntero(43.5)).toBe("$44");
    expect(formatCurrencyEntero(11.01)).toBe("$12");
  });

  it("un monto ya entero se queda igual, aunque traiga ruido de decimales", async () => {
    const { formatCurrencyEntero } = await import("../patientData");
    expect(formatCurrencyEntero(18)).toBe("$18");
    expect(formatCurrencyEntero(18.0000001)).toBe("$18");
    expect(formatCurrencyEntero(0.1 + 0.2 + 59.7)).toBe("$60");
  });
});
