import { describe, expect, it } from "vitest";
import {
  ACCION_NOTIFICACION,
  TEXTO_NOTIFICACION,
  idNotificacion,
  interconsultaDeLaLiga,
  ordenarNotificaciones,
  requiereDecision,
  rutaNotificaciones,
  sinLeer,
} from "../notificacionesConecta";
import { aprobadorDeSolicitud } from "../invitacionesConecta";

describe("avisos de MO Conecta", () => {
  it("los textos son los acordados y no mencionan datos clínicos", () => {
    expect(TEXTO_NOTIFICACION.acceso_solicitado).toBe("Tienes una solicitud de acceso a una interconsulta");
    expect(ACCION_NOTIFICACION.acceso_solicitado).toBe("Revisar solicitud");
    expect(TEXTO_NOTIFICACION.acceso_aprobado).toBe("Tu acceso fue aprobado");
    expect(ACCION_NOTIFICACION.acceso_aprobado).toBe("Abrir interconsulta");
  });

  it("la bandeja es personal y el id depende de la solicitud (no se duplica)", () => {
    expect(rutaNotificaciones("u1")).toBe("users/u1/preferenciasConecta/avisos/notificaciones");
    expect(idNotificacion("acceso_solicitado", "s1")).toBe(idNotificacion("acceso_solicitado", "s1"));
    expect(idNotificacion("acceso_solicitado", "s1")).not.toBe(idNotificacion("acceso_aprobado", "s1"));
  });

  it("cuenta los no leídos y ordena de lo más reciente a lo más viejo", () => {
    const lista = [
      { id: "a", creadoEl: "2026-12-01T10:00:00Z", leida: true },
      { id: "b", creadoEl: "2026-12-03T10:00:00Z", leida: false },
      { id: "c", creadoEl: "2026-12-02T10:00:00Z", leida: false },
    ];
    expect(sinLeer(lista)).toBe(2);
    expect(ordenarNotificaciones(lista).map((n) => n.id)).toEqual(["b", "c", "a"]);
  });

  it("solo pide decisión mientras la solicitud sigue pendiente", () => {
    expect(requiereDecision("acceso_solicitado", "pendiente")).toBe(true);
    expect(requiereDecision("acceso_solicitado", "aprobada")).toBe(false);
    expect(requiereDecision("acceso_aprobado", "pendiente")).toBe(false);
    expect(requiereDecision("acceso_solicitado", undefined)).toBe(false);
  });

  it("la liga de una interconsulta solo acepta ids con forma de id", () => {
    expect(interconsultaDeLaLiga("?conecta=AbC123xyz")).toBe("AbC123xyz");
    expect(interconsultaDeLaLiga("?conecta=../../x")).toBeNull();
    expect(interconsultaDeLaLiga("?otra=1")).toBeNull();
    expect(interconsultaDeLaLiga("")).toBeNull();
  });

  it("quien aprueba sale del uid guardado en la solicitud o, si es anterior, de quien envió el caso", () => {
    expect(aprobadorDeSolicitud({ aprobadorUid: "A" }, { odontologoRemitenteUid: "B" })).toBe("A");
    expect(aprobadorDeSolicitud({}, { odontologoRemitenteUid: "B" })).toBe("B");
  });
});
