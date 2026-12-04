import { NextResponse } from "next/server";
import { estadoCupo } from "@/lib/anioGratisServer";

/** Cuántos lugares quedan en la campaña "Año gratis". Es público (lo ve quien aún no tiene cuenta, en la pantalla
 * de entrada) y solo devuelve conteos: ningún dato de ninguna clínica. */
export async function GET() {
  try {
    const cupo = await estadoCupo();
    return NextResponse.json(cupo, { headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60" } });
  } catch {
    return NextResponse.json({ error: "No se pudo consultar el cupo." }, { status: 500 });
  }
}
