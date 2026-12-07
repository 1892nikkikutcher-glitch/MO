import { NextRequest, NextResponse } from "next/server";
import { verificarSesion } from "@/lib/adminAuth";
import { dbAdmin } from "@/lib/firebaseAdmin";
import { normalizarWhatsappMx } from "@/lib/avisoAnioGratis";
import type { ClinicInfo } from "@/lib/patientData";

/** Guarda el WhatsApp que el dueño dio al registrarse, para avisarle de novedades y promociones. La clínica sale del
 * TOKEN verificado (nunca del cuerpo) y solo la cuenta dueña de su clínica puede guardarlo. Si ya había uno, no se
 * pisa: cambiarlo después es cosa de ese dueño desde su consultorio. */
export async function POST(req: NextRequest) {
  const sesion = await verificarSesion(req);
  if (sesion instanceof NextResponse) return sesion;
  const cuerpo = await req.json().catch(() => ({}));
  const whatsapp = normalizarWhatsappMx((cuerpo as { whatsapp?: unknown } | null)?.whatsapp);
  if (!whatsapp) return NextResponse.json({ error: "Escribe un número de WhatsApp de 10 dígitos." }, { status: 400 });

  try {
    const ref = dbAdmin.collection("clinics").doc(sesion.uid);
    const snap = await ref.get();
    if (!snap.exists) return NextResponse.json({ ok: true, guardado: false });
    const clinic = snap.data() as ClinicInfo;
    if (clinic.ownerId !== sesion.uid) return NextResponse.json({ ok: true, guardado: false });
    if (clinic.whatsappContacto) return NextResponse.json({ ok: true, guardado: false });
    await ref.set({ whatsappContacto: whatsapp } satisfies Partial<ClinicInfo>, { merge: true });
    return NextResponse.json({ ok: true, guardado: true });
  } catch {
    return NextResponse.json({ error: "No se pudo guardar el WhatsApp." }, { status: 500 });
  }
}
