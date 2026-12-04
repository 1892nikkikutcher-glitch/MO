import { NextRequest, NextResponse } from "next/server";
import { verificarSesion } from "@/lib/adminAuth";
import { confirmarReferido } from "@/lib/anioGratisServer";

/** La clínica invitada pregunta si ya puede activar su referido. El servidor comprueba por su cuenta que ya hay un
 * paciente registrado: el cliente no puede declararlo. */
export async function POST(req: NextRequest) {
  const sesion = await verificarSesion(req);
  if (sesion instanceof NextResponse) return sesion;
  try {
    return NextResponse.json({ ok: true, ...(await confirmarReferido(sesion.uid)) });
  } catch {
    return NextResponse.json({ error: "No se pudo confirmar el referido." }, { status: 500 });
  }
}
