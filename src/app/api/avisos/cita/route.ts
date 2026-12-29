import { NextRequest, NextResponse } from "next/server";
import { getMessaging } from "firebase-admin/messaging";
import { verificarSesion } from "@/lib/adminAuth";
import { dbAdmin } from "@/lib/firebaseAdmin";
import { aplicarRateLimit, esMiembroActivoDeClinica } from "@/lib/conectaServer";
import { esIdClinicaValido, rutaDatosClinica } from "@/lib/clinicaId";
import { destinatariosDeAviso, esTipoAviso, textoDeAviso, type MiembroParaAviso } from "@/lib/avisosPuro";
import type { CitaAgenda, Recurso } from "@/lib/patientData";

const ESTATUS_ESPERADO = { cancelada: "Cancelada", espera: "En espera" } as const;

/** Manda la alerta de una cita. Del cliente solo se aceptan ids: la cita, el equipo y el texto salen de la base. */
export async function POST(req: NextRequest) {
  const sesion = await verificarSesion(req);
  if (sesion instanceof NextResponse) return sesion;
  const { clinicaId, citaId, tipo, tokenPropio } = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  if (typeof clinicaId !== "string" || !esIdClinicaValido(clinicaId) || typeof citaId !== "string" || !/^[^/]{1,200}$/.test(citaId) || !esTipoAviso(tipo)) {
    return NextResponse.json({ error: "Petición no válida." }, { status: 400 });
  }
  if (!(await esMiembroActivoDeClinica(sesion.uid, clinicaId))) return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  if (!(await aplicarRateLimit(`avisos-cita-${sesion.uid}`, 60, 10))) return NextResponse.json({ error: "Demasiados avisos." }, { status: 429 });

  const base = rutaDatosClinica(clinicaId);
  const citaSnap = await dbAdmin.doc(`${base}/citas/${citaId}`).get();
  const cita = citaSnap.data() as CitaAgenda | undefined;
  if (!cita || (tipo !== "nueva" && cita.estatus !== ESTATUS_ESPERADO[tipo])) return NextResponse.json({ ok: true, enviados: 0 });

  const [recursosSnap, miembrosSnap, dispositivosSnap] = await Promise.all([
    dbAdmin.collection(`${base}/recursos`).get(),
    dbAdmin.collection("clinicMembers").where("clinicId", "==", clinicaId).get(),
    dbAdmin.collection("avisosDispositivos").where("clinicaId", "==", clinicaId).get(),
  ]);
  const recursos = recursosSnap.docs.map((d) => ({ ...(d.data() as Recurso), id: d.id }));
  const miembros = miembrosSnap.docs.map((d) => d.data() as MiembroParaAviso);
  const para = destinatariosDeAviso(tipo, cita, recursos, miembros);
  const destinos = dispositivosSnap.docs.filter((d) => para.has(d.data().uid) && d.data().token !== tokenPropio);
  if (destinos.length === 0) return NextResponse.json({ ok: true, enviados: 0 });

  const { titulo, cuerpo } = textoDeAviso(tipo, cita);
  const resultado = await getMessaging().sendEachForMulticast({
    tokens: destinos.map((d) => d.data().token as string),
    data: { titulo, cuerpo, etiqueta: `${citaId}:${tipo}` },
    webpush: { headers: { Urgency: "high", TTL: "3600" } },
  });
  // Los celulares que ya no existen (app borrada, permiso retirado) se olvidan.
  await Promise.all(
    resultado.responses.map((r, i) =>
      r.error?.code === "messaging/registration-token-not-registered" ? destinos[i].ref.delete() : undefined
    )
  );
  return NextResponse.json({ ok: true, enviados: resultado.successCount });
}
