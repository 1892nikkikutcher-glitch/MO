import { describe, expect, it } from "vitest";
import {
  celdaCsv,
  csvPacientes,
  esColeccionPersonal,
  esDocumentoExcluido,
  formatoTamano,
  nombreArchivoRespaldo,
  rutaEnZip,
  textoLeeme,
  valorAJson,
} from "../respaldoClinica";

describe("valorAJson", () => {
  it("convierte Timestamp, fechas, referencias y bytes a JSON legible", () => {
    const timestamp = { toDate: () => new Date("2026-12-09T15:30:00.000Z") };
    const referencia = { path: "users/c1/pacientes/p1", firestore: {} };
    const salida = valorAJson({
      alta: timestamp,
      cita: new Date("2026-01-02T00:00:00.000Z"),
      paciente: referencia,
      punto: { latitude: 19.3, longitude: -99.6 },
      anidado: { lista: [timestamp, null, undefined, 3] },
      ausente: undefined,
    });
    expect(salida).toEqual({
      alta: "2026-12-09T15:30:00.000Z",
      cita: "2026-01-02T00:00:00.000Z",
      paciente: "users/c1/pacientes/p1",
      punto: { latitud: 19.3, longitud: -99.6 },
      anidado: { lista: ["2026-12-09T15:30:00.000Z", null, null, 3] },
    });
  });

  it("conserva textos, números, booleanos y null", () => {
    expect(valorAJson("ñandú")).toBe("ñandú");
    expect(valorAJson(0)).toBe(0);
    expect(valorAJson(false)).toBe(false);
    expect(valorAJson(null)).toBeNull();
  });

  it("codifica bytes en base64", () => {
    expect(valorAJson(new Uint8Array([72, 105]))).toEqual({ base64: "SGk=" });
  });
});

describe("qué se respalda", () => {
  it("deja fuera lo personal de quien fundó la clínica y la suscripción", () => {
    expect(esColeccionPersonal("contactosColegas")).toBe(true);
    expect(esColeccionPersonal("preferenciasConecta")).toBe(true);
    expect(esColeccionPersonal("pacientes")).toBe(false);
    expect(esDocumentoExcluido("config/suscripcion")).toBe(true);
    expect(esDocumentoExcluido("config/horario")).toBe(false);
  });
});

describe("CSV", () => {
  it("escapa comillas y evita fórmulas de Excel", () => {
    expect(celdaCsv('Dra. "Ana"')).toBe('"Dra. ""Ana"""');
    expect(celdaCsv("=HIPERVINCULO(\"http://x\")")).toBe('"\'=HIPERVINCULO(""http://x"")"');
    expect(celdaCsv("+5215512345678")).toBe('"\'+5215512345678"');
    expect(celdaCsv(undefined)).toBe('""');
  });

  it("lista solo pacientes de primer nivel, ordenados, con BOM para los acentos", () => {
    const csv = csvPacientes([
      { ruta: "pacientes/b", datos: { name: "Óscar Ruiz", phone: "7221112233", email: "o@x.com" } },
      { ruta: "pacientes/a", datos: { name: "Ana López", phone: "7224445566", notas: "Alérgica, a la penicilina" } },
      { ruta: "pacientes/a/pagos/z", datos: { monto: 500 } },
    ]);
    expect(csv.startsWith("﻿")).toBe(true);
    const filas = csv.trim().split("\r\n");
    expect(filas).toHaveLength(3);
    expect(filas[1]).toContain("Ana López");
    expect(filas[1]).toContain('"Alérgica, a la penicilina"');
    expect(filas[2]).toContain("Óscar Ruiz");
  });
});

describe("nombres de archivo", () => {
  it("arma un nombre sin acentos ni símbolos", () => {
    expect(nombreArchivoRespaldo("Sonríe X Todos Dental / Prime", new Date("2026-12-09T10:00:00Z"))).toBe(
      "respaldo-sonrie-x-todos-dental-prime-2026-12-09.zip"
    );
    expect(nombreArchivoRespaldo("???", new Date("2026-12-09T10:00:00Z"))).toBe("respaldo-clinica-2026-12-09.zip");
  });

  it("la ruta dentro del ZIP no puede salirse de la carpeta archivos/", () => {
    expect(rutaEnZip("users/c1/pacientes/p1/fotos/perfil/a.jpg", "users/c1/")).toBe("archivos/pacientes/p1/fotos/perfil/a.jpg");
    expect(rutaEnZip("users/c1/../../etc/passwd", "users/c1/")).toBe("archivos/etc/passwd");
    expect(rutaEnZip("users/c1/", "users/c1/")).toBe("archivos/sin-nombre");
  });

  it("formatea tamaños", () => {
    expect(formatoTamano(512)).toBe("512 B");
    expect(formatoTamano(2048)).toBe("2 KB");
    expect(formatoTamano(5 * 1024 * 1024)).toBe("5.0 MB");
    expect(formatoTamano(3 * 1024 * 1024 * 1024)).toBe("3.00 GB");
  });
});

describe("LEEME", () => {
  const base = {
    nombreClinica: "Sonríe X Todos Dental",
    generadoEl: new Date("2026-12-09T10:00:00Z"),
    generadoPor: "doc@ejemplo.com",
    conteos: { pacientes: 12, citas: 1 },
    archivosIncluidos: 3,
    archivosOmitidos: [] as string[],
    incluyeArchivos: true,
  };

  it("explica el contenido y lo que queda fuera", () => {
    const t = textoLeeme(base);
    expect(t).toContain("Sonríe X Todos Dental");
    expect(t).toContain("pacientes: 12 registros");
    expect(t).toContain("citas: 1 registro");
    expect(t).not.toMatch(/[^\r]\n/);
    expect(textoLeeme({ ...base, anidados: { pacientes: 40 } })).toContain("pacientes: 12 registros (y 40 más que cuelgan de ellos");
    expect(t).toContain("3 archivos");
    expect(t).toContain("contactos de colegas");
  });

  it("avisa cuando no se incluyeron archivos y lista los que fallaron", () => {
    expect(textoLeeme({ ...base, incluyeArchivos: false })).toContain("No se incluyeron las fotografías");
    const con = textoLeeme({ ...base, archivosOmitidos: ["users/c1/pacientes/p1/fotos/a.jpg"] });
    expect(con).toContain("no se pudieron descargar (1)");
    expect(con).toContain("users/c1/pacientes/p1/fotos/a.jpg");
  });
});
