import { NextRequest, NextResponse } from "next/server";
import { verificarSesion } from "@/lib/adminAuth";
import { solicitudAccesoResolverSchema } from "@/lib/conectaSchemas";
import { detalleSolicitudAcceso, resolverSolicitudAcceso } from "@/lib/conectaInvitaciones";
import { ConectaError } from "@/lib/conectaServer";
import { authAdmin } from "@/lib/firebaseAdmin";

type Params = { params: Promise<{ id: string; solicitudId: string }> };

/** Detalle de una solicitud para quien debe decidirla (o para quien la pidió): nombre y correo verificado de quien
 * pidió acceso, estado y si puede decidir. Sin datos clínicos. */
export async function GET(req: NextRequest, { params }: Params) {
  const sesion = await verificarSesion(req);
  if (sesion instanceof NextResponse) return sesion;
  const { id, solicitudId } = await params;
  try {
    const detalle = await detalleSolicitudAcceso(sesion.uid, id, solicitudId, async (uid) => {
      const cuenta = await authAdmin.getUser(uid);
      return { displayName: cuenta.displayName, email: cuenta.email };
    });
    return NextResponse.json(detalle);
  } catch (err) {
    if (err instanceof ConectaError) return NextResponse.json({ error: err.message }, { status: err.status });
    throw err;
  }
}

/** Aprobar/rechazar una solicitud de acceso creada cuando el correo
 * verificado de quien reclamó una invitación no coincidía con el
 * destinatario declarado — solo un participante actual del caso resuelve. */
export async function PATCH(req: NextRequest, { params }: Params) {
  const sesion = await verificarSesion(req);
  if (sesion instanceof NextResponse) return sesion;
  const { id, solicitudId } = await params;

  const parsed = solicitudAccesoResolverSchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "Acción inválida." }, { status: 400 });

  try {
    await resolverSolicitudAcceso(sesion.uid, id, solicitudId, parsed.data.accion);
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof ConectaError) return NextResponse.json({ error: err.message }, { status: err.status });
    throw err;
  }
}
