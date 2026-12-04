import { NextRequest, NextResponse } from "next/server";
import { verificarSesion } from "@/lib/adminAuth";
import { reclamarAnioGratis } from "@/lib/anioGratisServer";

/** Reclama un lugar del "Año gratis" para la clínica propia de quien hace la petición. La clínica sale del TOKEN
 * verificado, nunca del cuerpo: nadie puede reclamar ni gastar el cupo de otra cuenta. */
export async function POST(req: NextRequest) {
  const sesion = await verificarSesion(req);
  if (sesion instanceof NextResponse) return sesion;
  try {
    return NextResponse.json({ ok: true, ...(await reclamarAnioGratis(sesion.uid)) });
  } catch {
    return NextResponse.json({ error: "No se pudo reclamar el año gratis." }, { status: 500 });
  }
}
