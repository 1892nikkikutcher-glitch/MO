import { NextRequest, NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { z } from "zod";
import { verificarSesion } from "@/lib/adminAuth";
import { aplicarRateLimit } from "@/lib/conectaServer";
import { dbAdmin } from "@/lib/firebaseAdmin";
import { construirRegistroAcceso } from "@/lib/bitacoraAcceso";
import { decidirSolicitudUnion, normalizarCodigoUnion } from "@/lib/unionClinica";

const cuerpoSchema = z.object({
  codigo: z.string().trim().min(1).max(40),
  nombre: z.string().trim().max(120).optional(),
});

const error = (mensaje: string, estado: number) => NextResponse.json({ error: mensaje }, { status: estado });

/** Una persona con sesión escribe el código general de una clínica. NO recibe acceso: queda como solicitud
 * "pendiente" en `clinicMembers` hasta que un administrador de esa clínica la apruebe (y le elija el rol).
 * - La persona sale del TOKEN verificado, nunca del cuerpo; la clínica sale del código.
 * - El rol de una solicitud nueva siempre es el más bajo (`colaborador`): el que aprueba decide el definitivo.
 * - Quien estaba desactivado vuelve a "pendiente": el código no lo reactiva.
 * - Deja constancia en `clinicAccessLog`. */
export async function POST(req: NextRequest) {
  const sesion = await verificarSesion(req);
  if (sesion instanceof NextResponse) return sesion;

  const parsed = cuerpoSchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return error("Escribe el código de la clínica.", 400);

  // Freno contra adivinar códigos: pocos intentos por persona y por hora.
  if (!(await aplicarRateLimit(`union_${sesion.uid}`, 10, 60))) {
    return error("Demasiados intentos. Espera un rato y vuelve a intentarlo.", 429);
  }

  const codigo = normalizarCodigoUnion(parsed.data.codigo);
  const noValido = () => error("El código no es válido o ya no está vigente.", 404);
  if (!codigo) return noValido();

  const codigoSnap = await dbAdmin.collection("clinicCodigos").doc(codigo).get();
  const datosCodigo = codigoSnap.data() as { clinicId?: string; activo?: boolean } | undefined;
  if (!codigoSnap.exists || !datosCodigo?.clinicId || datosCodigo.activo === false) return noValido();
  const clinicId = datosCodigo.clinicId;

  const clinicaSnap = await dbAdmin.collection("clinics").doc(clinicId).get();
  if (!clinicaSnap.exists) return noValido();
  const nombreClinica = (clinicaSnap.data() as { nombre?: string }).nombre || "la clínica";

  const memberRef = dbAdmin.collection("clinicMembers").doc(`${clinicId}_${sesion.uid}`);
  const existente = (await memberRef.get()).data() as { status?: string } | undefined;
  const decision = decidirSolicitudUnion(existente ?? null);

  if (decision === "ya_activo") return NextResponse.json({ ok: true, estado: "ya_activo", nombreClinica });
  if (decision === "ya_pendiente") return NextResponse.json({ ok: true, estado: "ya_pendiente", nombreClinica });

  const correo = sesion.email ?? "";
  const nombre = parsed.data.nombre || correo.split("@")[0] || "";
  const lote = dbAdmin.batch();
  lote.set(memberRef, { clinicId, uid: sesion.uid, nombre, correo, role: "colaborador", status: "pendiente" });
  lote.set(dbAdmin.collection("clinicAccessLog").doc(), {
    ...construirRegistroAcceso({
      clinicId,
      accion: "solicito_union",
      actorUid: sesion.uid,
      actorCorreo: correo,
      objetivoUid: sesion.uid,
      objetivoNombre: nombre,
      objetivoCorreo: correo,
      detalle: decision === "reabrir" ? "tenía el acceso desactivado" : undefined,
    }),
    en: FieldValue.serverTimestamp(),
  });
  await lote.commit();

  return NextResponse.json({ ok: true, estado: "pendiente", nombreClinica });
}
