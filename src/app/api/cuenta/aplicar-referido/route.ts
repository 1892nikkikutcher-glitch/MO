import { NextRequest, NextResponse } from "next/server";
import { verificarSesion } from "@/lib/adminAuth";
import { aplicarReferido } from "@/lib/anioGratisServer";

/** La clínica recién registrada dice con qué código llegó. Solo se acepta en los primeros días de la cuenta y una
 * sola vez; el invitado y quien invitó ganan días hasta que el invitado registre su primer paciente. */
export async function POST(req: NextRequest) {
  const sesion = await verificarSesion(req);
  if (sesion instanceof NextResponse) return sesion;
  const body = await req.json().catch(() => ({}));
  try {
    return NextResponse.json({ ok: true, estado: await aplicarReferido(sesion.uid, body?.codigo) });
  } catch {
    return NextResponse.json({ error: "No se pudo aplicar el código." }, { status: 500 });
  }
}
