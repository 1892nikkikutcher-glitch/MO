import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../enviarCorreoServidor", () => ({ correoConfigurado: vi.fn(), enviarCorreo: vi.fn() }));
vi.mock("../firebaseAdmin", () => ({ authAdmin: { getUser: vi.fn() } }));

import { correoConfigurado, enviarCorreo } from "../enviarCorreoServidor";
import { authAdmin } from "../firebaseAdmin";
import { avisarInstalacionPorCorreo } from "../avisoInstalacionCorreo";

const args = { clinicNombre: "Clínica <Sonrisa>", autor: "Dra. Ana", mensaje: "Quiero ayuda & rapidez" };

describe("avisarInstalacionPorCorreo", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    delete process.env.CORREO_AVISOS_ADMIN;
    delete process.env.NEXT_PUBLIC_ADMIN_UID;
  });

  it("no hace nada si el correo no está configurado", async () => {
    vi.mocked(correoConfigurado).mockReturnValue(false);
    expect(await avisarInstalacionPorCorreo(args)).toBe(false);
    expect(enviarCorreo).not.toHaveBeenCalled();
  });

  it("manda el aviso al correo fijo y escapa el HTML", async () => {
    vi.mocked(correoConfigurado).mockReturnValue(true);
    process.env.CORREO_AVISOS_ADMIN = "dueno@ejemplo.test";
    expect(await avisarInstalacionPorCorreo(args)).toBe(true);
    const enviado = vi.mocked(enviarCorreo).mock.calls[0][0];
    expect(enviado.para).toBe("dueno@ejemplo.test");
    expect(enviado.asunto).toContain("Clínica <Sonrisa>");
    expect(enviado.html).toContain("Clínica &lt;Sonrisa&gt;");
    expect(enviado.html).toContain("ayuda &amp; rapidez");
  });

  it("sin correo fijo usa el correo de la cuenta dueña", async () => {
    vi.mocked(correoConfigurado).mockReturnValue(true);
    process.env.NEXT_PUBLIC_ADMIN_UID = "uid-dueno";
    vi.mocked(authAdmin.getUser).mockResolvedValue({ email: "cuenta@ejemplo.test" } as never);
    expect(await avisarInstalacionPorCorreo(args)).toBe(true);
    expect(vi.mocked(enviarCorreo).mock.calls[0][0].para).toBe("cuenta@ejemplo.test");
  });

  it("si el envío falla no lanza error", async () => {
    vi.mocked(correoConfigurado).mockReturnValue(true);
    process.env.CORREO_AVISOS_ADMIN = "dueno@ejemplo.test";
    vi.mocked(enviarCorreo).mockRejectedValue(new Error("SMTP caído"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await avisarInstalacionPorCorreo(args)).toBe(false);
  });
});
