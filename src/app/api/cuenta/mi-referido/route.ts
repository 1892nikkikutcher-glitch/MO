import { NextRequest, NextResponse } from "next/server";
import { verificarSesion } from "@/lib/adminAuth";
import { miReferido } from "@/lib/anioGratisServer";

/** El código de referido de la clínica propia y cuánto lleva ganado por invitar colegas. */
export async function GET(req: NextRequest) {
  const sesion = await verificarSesion(req);
  if (sesion instanceof NextResponse) return sesion;
  try {
    const datos = await miReferido(sesion.uid);
    if (!datos) return NextResponse.json({ error: "Tu consultorio aún no está listo." }, { status: 404 });
    return NextResponse.json({ ok: true, ...datos });
  } catch {
    return NextResponse.json({ error: "No se pudo consultar tu código." }, { status: 500 });
  }
}
