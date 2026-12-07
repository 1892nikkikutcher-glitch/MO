import { authAdmin } from "./firebaseAdmin";
import { correoConfigurado, enviarCorreo } from "./enviarCorreoServidor";

function escaparHtml(texto: string) {
  return texto.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** A quién se avisa: la variable CORREO_AVISOS_ADMIN (si la pones en Vercel) o, si no, el correo de la cuenta
 * dueña de la plataforma (NEXT_PUBLIC_ADMIN_UID). */
async function correoDelDueno(): Promise<string | null> {
  const fijo = process.env.CORREO_AVISOS_ADMIN?.trim();
  if (fijo) return fijo;
  const uid = process.env.NEXT_PUBLIC_ADMIN_UID;
  if (!uid) return null;
  const usuario = await authAdmin.getUser(uid);
  return usuario.email ?? null;
}

/** Avisa por correo al dueño de la plataforma que un consultorio pidió instalación asistida.
 *
 * Es un aviso de cortesía: si el correo no está configurado en Vercel (SMTP_*) o falla el envío, no pasa nada
 * y la solicitud sigue viéndose en el Panel de administrador. Nunca lanza error. */
export async function avisarInstalacionPorCorreo(args: { clinicNombre: string; autor: string; mensaje: string }): Promise<boolean> {
  try {
    if (!correoConfigurado()) return false;
    const para = await correoDelDueno();
    if (!para) return false;
    const asunto = `Instalación asistida: ${args.clinicNombre}`;
    const texto = `${args.clinicNombre} (${args.autor}) pidió instalación asistida.\n\n${args.mensaje}\n\nTambién la ves en el Panel de Superadministrador → Sugerencias recibidas.`;
    const html = `<p><strong>${escaparHtml(args.clinicNombre)}</strong> (${escaparHtml(args.autor)}) pidió instalación asistida.</p><pre style="font-family:inherit;white-space:pre-wrap">${escaparHtml(args.mensaje)}</pre><p>También la ves en el Panel de Superadministrador → Sugerencias recibidas.</p>`;
    await enviarCorreo({ para, asunto, texto, html });
    return true;
  } catch (error) {
    console.error("No se pudo avisar por correo la instalación asistida:", error);
    return false;
  }
}
