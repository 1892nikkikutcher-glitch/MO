import { NextRequest, NextResponse } from "next/server";
import { verificarSesion } from "@/lib/adminAuth";
import { estadoDeInvitacionParaCuenta } from "@/lib/conectaInvitaciones";
import { ConectaError } from "@/lib/conectaServer";

type Params = { params: Promise<{ token: string }> };

/** Qué pasó con esta cuenta y este enlace (sin pedir ni cambiar nada): la pantalla del enlace lo consulta al abrirse
 * para mostrar «pendiente», «aprobado» o «no aprobado» en vez de volver a empezar. Solo habla de la cuenta que llama. */
export async function GET(req: NextRequest, { params }: Params) {
  const sesion = await verificarSesion(req);
  if (sesion instanceof NextResponse) return sesion;
  const { token } = await params;
  try {
    return NextResponse.json(await estadoDeInvitacionParaCuenta(sesion.uid, token));
  } catch (err) {
    if (err instanceof ConectaError) return NextResponse.json({ error: err.message }, { status: err.status });
    throw err;
  }
}
