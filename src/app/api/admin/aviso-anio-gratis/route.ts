import { NextRequest, NextResponse } from "next/server";
import { verificarAdmin } from "@/lib/adminAuth";
import { enviarAvisoAnioGratis, vistaPreviaAvisoAnioGratis } from "@/lib/avisoAnioGratisServer";

export const maxDuration = 60;

/** Vista previa: a quién se le mandaría y con qué texto. No envía nada. Solo el dueño (ADMIN_UID). */
export async function GET(req: NextRequest) {
  const sesion = await verificarAdmin(req);
  if (sesion instanceof NextResponse) return sesion;
  return NextResponse.json(await vistaPreviaAvisoAnioGratis());
}

/** Envía el aviso a los consultorios de la vista previa. Exige `{ confirmar: true }` en el cuerpo. */
export async function POST(req: NextRequest) {
  const sesion = await verificarAdmin(req);
  if (sesion instanceof NextResponse) return sesion;
  const cuerpo = await req.json().catch(() => ({}));
  if (cuerpo?.confirmar !== true) {
    return NextResponse.json({ error: "Falta la confirmación del envío." }, { status: 400 });
  }
  try {
    return NextResponse.json(await enviarAvisoAnioGratis());
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "No se pudo enviar." }, { status: 400 });
  }
}
