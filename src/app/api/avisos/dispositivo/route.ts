import { NextRequest, NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { verificarSesion } from "@/lib/adminAuth";
import { dbAdmin } from "@/lib/firebaseAdmin";
import { esMiembroActivoDeClinica } from "@/lib/conectaServer";
import { esIdClinicaValido } from "@/lib/clinicaId";

/** Alta y baja del celular que recibe alertas. La colección `avisosDispositivos` solo la toca el servidor (las reglas
 * de Firestore la niegan a los clientes). */
export async function POST(req: NextRequest) {
  const sesion = await verificarSesion(req);
  if (sesion instanceof NextResponse) return sesion;
  const { clinicaId, token, accion } = (await req.json().catch(() => ({}))) as { clinicaId?: string; token?: string; accion?: string };
  if (typeof token !== "string" || token.length < 20 || token.length > 4096) {
    return NextResponse.json({ error: "Dispositivo no válido." }, { status: 400 });
  }
  const ref = dbAdmin.collection("avisosDispositivos").doc(createHash("sha256").update(token).digest("hex"));
  if (accion === "baja") {
    const snap = await ref.get();
    if (snap.exists && snap.data()?.uid === sesion.uid) await ref.delete();
    return NextResponse.json({ ok: true });
  }
  if (typeof clinicaId !== "string" || !esIdClinicaValido(clinicaId) || !(await esMiembroActivoDeClinica(sesion.uid, clinicaId))) {
    return NextResponse.json({ error: "No perteneces a esa clínica." }, { status: 403 });
  }
  await ref.set({ clinicaId, uid: sesion.uid, token, actualizado: new Date().toISOString() });
  return NextResponse.json({ ok: true });
}
