import { NextRequest, NextResponse } from "next/server";
import { verificarSesion } from "@/lib/adminAuth";
import { marcarNotificacionLeida } from "@/lib/conectaNotificaciones";
import { ConectaError } from "@/lib/conectaServer";

type Params = { params: Promise<{ id: string }> };

/** Marca un aviso propio como leído (abrirlo lo hace). Solo toca la bandeja de quien llama: el uid sale de la sesión,
 * nunca del cuerpo ni de la ruta. No resuelve ninguna solicitud. */
export async function POST(req: NextRequest, { params }: Params) {
  const sesion = await verificarSesion(req);
  if (sesion instanceof NextResponse) return sesion;
  const { id } = await params;
  if (!/^[a-z_]+_[A-Za-z0-9]{1,100}$/.test(id)) return NextResponse.json({ error: "Aviso inválido." }, { status: 400 });
  try {
    await marcarNotificacionLeida(sesion.uid, id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof ConectaError) return NextResponse.json({ error: err.message }, { status: err.status });
    throw err;
  }
}
