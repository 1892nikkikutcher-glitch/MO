import { describe, expect, it } from "vitest";
import { agregarFotoALista } from "../fotosListaPura";
import type { FotoPaciente } from "../patientData";

const f = (id: string): FotoPaciente => ({ id, url: `https://x/${id}`, path: `p/${id}`, name: `${id}.jpg`, fecha: "2026-12-20" });

describe("agregarFotoALista", () => {
  it("sin documento previo crea el expediente con las listas vacías y la foto", () => {
    const r = agregarFotoALista(null, "extraorales", f("a"));
    expect(r.extraorales.map((x) => x.id)).toEqual(["a"]);
    expect(r.intraorales).toEqual([]);
  });
  it("agrega al final sin tocar las demás", () => {
    const antes = { extraorales: [f("a")], intraorales: [f("i")] };
    const r = agregarFotoALista(antes, "extraorales", f("b"));
    expect(r.extraorales.map((x) => x.id)).toEqual(["a", "b"]);
    expect(r.intraorales).toBe(antes.intraorales);
  });
  it("un reintento no duplica la foto", () => {
    const una = agregarFotoALista({ extraorales: [], intraorales: [] }, "extraorales", f("a"));
    const dos = agregarFotoALista(una, "extraorales", f("a"));
    expect(dos.extraorales).toHaveLength(1);
  });
  it("crea listas opcionales que el documento no tenía (radiografías, documentos, notas)", () => {
    expect(agregarFotoALista({ extraorales: [], intraorales: [] }, "radiografias", f("r")).radiografias?.map((x) => x.id)).toEqual(["r"]);
    expect(agregarFotoALista({ extraorales: [], intraorales: [] }, "notasEvolucion", f("n")).notasEvolucion?.map((x) => x.id)).toEqual(["n"]);
  });
  it("perfil e INE reemplazan a la anterior", () => {
    const r = agregarFotoALista({ extraorales: [], intraorales: [], perfil: f("vieja") }, "perfil", f("nueva"));
    expect(r.perfil?.id).toBe("nueva");
    expect(agregarFotoALista(null, "ineFrente", f("i")).ineFrente?.id).toBe("i");
  });
});
