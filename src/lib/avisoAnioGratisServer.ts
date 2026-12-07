import { authAdmin, dbAdmin } from "./firebaseAdmin";
import { correoConfigurado, enviarCorreo } from "./enviarCorreoServidor";
import { estadoCupo } from "./anioGratisServer";
import { armarCorreoAnioGratis, puedeRecibirAvisoAnioGratis, type CorreoAnioGratis } from "./avisoAnioGratis";
import { CAMPANA_ANIO_GRATIS } from "./planesConfig";
import type { ClinicInfo, SuscripcionPlan } from "./patientData";

/** Aviso del año gratis a los consultorios que ya existían. Solo lo dispara el dueño de la plataforma desde el
 * Panel de administrador (ver /api/admin/aviso-anio-gratis). Quién recibe: los mismos que pueden reclamar el año
 * (en prueba, sin cortesía, cuenta activa, sin año ya reclamado) y que no han recibido este aviso antes. */

const COLECCION_AVISOS = "avisosAnioGratis";

export type DestinatarioAnioGratis = { clinicId: string; nombre: string; correo: string };

function origenApp() {
  return (process.env.NEXT_PUBLIC_APP_URL || "https://mo-ten-lime.vercel.app").replace(/\/$/, "");
}

export async function destinatariosAnioGratis(): Promise<DestinatarioAnioGratis[]> {
  const duenoUid = process.env.NEXT_PUBLIC_ADMIN_UID;
  const [clinicsSnap, avisadosSnap] = await Promise.all([dbAdmin.collection("clinics").get(), dbAdmin.collection(COLECCION_AVISOS).get()]);
  const yaAvisados = new Set(avisadosSnap.docs.map((d) => d.id));
  const resultado: DestinatarioAnioGratis[] = [];

  for (const doc of clinicsSnap.docs) {
    const clinic = doc.data() as ClinicInfo;
    if (yaAvisados.has(doc.id)) continue;
    if (!clinic.ownerId || clinic.ownerId === duenoUid) continue;

    const suscripcion = await leerSuscripcion(doc.id);
    if (!puedeRecibirAvisoAnioGratis(clinic, suscripcion)) continue;

    const correo = await correoDeClinica(clinic);
    if (!correo) continue;
    resultado.push({ clinicId: doc.id, nombre: clinic.nombre || "", correo });
  }
  return resultado;
}

async function leerSuscripcion(clinicId: string): Promise<Partial<SuscripcionPlan>> {
  const snap = await dbAdmin.collection("users").doc(clinicId).collection("config").doc("suscripcion").get();
  return (snap.exists ? snap.data() : {}) as Partial<SuscripcionPlan>;
}

/** El correo de contacto del consultorio o, si nunca lo llenó, el del inicio de sesión. */
async function correoDeClinica(clinic: ClinicInfo): Promise<string> {
  const contacto = clinic.correoContacto?.trim();
  if (contacto) return contacto;
  try {
    return (await authAdmin.getUser(clinic.ownerId)).email ?? "";
  } catch {
    return "";
  }
}

export type ResultadoAvisoIndividual = "enviado" | "no-puede-recibir" | "sin-correo" | "sin-clinica";

/** Manda el aviso a UN consultorio (botón «Avisar» de la fila). A diferencia del envío masivo, se puede repetir: quien
 * lo pide ya vio si se le había avisado y confirmó. Anota el envío para que el masivo no se lo vuelva a mandar. */
export async function avisarAnioGratisAConsultorio(clinicId: string): Promise<{ estado: ResultadoAvisoIndividual; correo?: string }> {
  if (!correoConfigurado()) throw new Error("El correo no está configurado en Vercel (faltan SMTP_HOST, SMTP_USER y SMTP_PASS).");
  if (!CAMPANA_ANIO_GRATIS.activa) throw new Error("La campaña Año gratis está cerrada.");
  const snap = await dbAdmin.collection("clinics").doc(clinicId).get();
  if (!snap.exists) return { estado: "sin-clinica" };
  const clinic = snap.data() as ClinicInfo;
  if (!puedeRecibirAvisoAnioGratis(clinic, await leerSuscripcion(clinicId))) return { estado: "no-puede-recibir" };
  const correo = await correoDeClinica(clinic);
  if (!correo) return { estado: "sin-correo" };

  const cupo = await estadoCupo();
  const contenido = armarCorreoAnioGratis({ nombre: clinic.nombre || "", dias: CAMPANA_ANIO_GRATIS.dias, restantes: cupo.restantes, enlace: origenApp() });
  await enviarCorreo({ para: correo, ...contenido });
  await dbAdmin.collection(COLECCION_AVISOS).doc(clinicId).set({ enviadoEl: new Date().toISOString(), correo, manual: true });
  return { estado: "enviado", correo };
}

/** Cuándo se le avisó a cada consultorio (clinicId → fecha ISO). */
export async function avisosEnviados(): Promise<Record<string, string>> {
  const snap = await dbAdmin.collection(COLECCION_AVISOS).get();
  const resultado: Record<string, string> = {};
  for (const d of snap.docs) {
    const enviadoEl = d.data()?.enviadoEl;
    if (typeof enviadoEl === "string") resultado[d.id] = enviadoEl;
  }
  return resultado;
}

export async function vistaPreviaAvisoAnioGratis(): Promise<{
  configurado: boolean;
  campanaActiva: boolean;
  destinatarios: { nombre: string; correo: string }[];
  ejemplo: CorreoAnioGratis;
}> {
  const [lista, cupo] = await Promise.all([destinatariosAnioGratis(), estadoCupo()]);
  return {
    configurado: correoConfigurado(),
    campanaActiva: CAMPANA_ANIO_GRATIS.activa,
    destinatarios: lista.map(({ nombre, correo }) => ({ nombre, correo })),
    ejemplo: armarCorreoAnioGratis({ nombre: "[nombre del consultorio]", dias: CAMPANA_ANIO_GRATIS.dias, restantes: cupo.restantes, enlace: origenApp() }),
  };
}

/** Manda el correo a cada destinatario, uno por uno, y anota cada envío para que nunca se repita. Un fallo en un
 * correo no detiene a los demás. */
export async function enviarAvisoAnioGratis(): Promise<{ enviados: number; fallidos: number }> {
  if (!correoConfigurado()) throw new Error("El correo no está configurado.");
  if (!CAMPANA_ANIO_GRATIS.activa) throw new Error("La campaña Año gratis está cerrada.");
  const [lista, cupo] = await Promise.all([destinatariosAnioGratis(), estadoCupo()]);
  let enviados = 0;
  let fallidos = 0;
  for (const d of lista) {
    try {
      const correo = armarCorreoAnioGratis({ nombre: d.nombre, dias: CAMPANA_ANIO_GRATIS.dias, restantes: cupo.restantes, enlace: origenApp() });
      await enviarCorreo({ para: d.correo, ...correo });
      await dbAdmin.collection(COLECCION_AVISOS).doc(d.clinicId).set({ enviadoEl: new Date().toISOString(), correo: d.correo });
      enviados += 1;
    } catch (error) {
      console.error("No se pudo enviar el aviso del año gratis a", d.clinicId, error);
      fallidos += 1;
    }
  }
  return { enviados, fallidos };
}
