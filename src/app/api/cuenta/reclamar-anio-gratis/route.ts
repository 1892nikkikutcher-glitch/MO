import { NextRequest, NextResponse } from "next/server";
import { verificarSesion } from "@/lib/adminAuth";
import { reclamarAnioGratis } from "@/lib/anioGratisServer";
import { normalizarTipoCuenta } from "@/lib/anioGratis";

/** Reclama un lugar del "Año gratis" para la clínica propia de quien hace la petición. La clínica sale del TOKEN
 * verificado, nunca del cuerpo: nadie puede reclamar ni gastar el cupo de otra cuenta. Del cuerpo solo se toma lo
 * que la cuenta dijo ser al registrarse ("consultorio" o "clinica"); el año gratis es solo para consultorios. */
export async function POST(req: NextRequest) {
  const sesion = await verificarSesion(req);
  if (sesion instanceof NextResponse) return sesion;
  try {
    const cuerpo = await req.json().catch(() => ({}));
    const tipo = normalizarTipoCuenta((cuerpo as { tipoCuenta?: unknown } | null)?.tipoCuenta);
    return NextResponse.json({ ok: true, ...(await reclamarAnioGratis(sesion.uid, tipo)) });
  } catch {
    return NextResponse.json({ error: "No se pudo reclamar el año gratis." }, { status: 500 });
  }
}
