import { NextRequest, NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { z } from "zod";
import { verificarSesion } from "@/lib/adminAuth";
import { aplicarRateLimit, esAdminDeClinica } from "@/lib/conectaServer";
import { dbAdmin } from "@/lib/firebaseAdmin";
import { construirRegistroAcceso } from "@/lib/bitacoraAcceso";
import { indiceRespaldo, paginaArchivos, paginaColeccion } from "@/lib/respaldoClinicaServer";

// Cada llamada lee una página chica, pero el índice y las colecciones grandes pueden tardar.
export const maxDuration = 60;

const cuerpoSchema = z.discriminatedUnion("accion", [
  z.object({ accion: z.literal("indice"), clinicaId: z.string().trim().min(1).max(128), incluyeArchivos: z.boolean().optional() }),
  z.object({
    accion: z.literal("pagina"),
    clinicaId: z.string().trim().min(1).max(128),
    coleccion: z.string().trim().min(1).max(128),
    anidada: z.boolean(),
    despuesDe: z.string().max(512).optional(),
  }),
  z.object({ accion: z.literal("archivos"), clinicaId: z.string().trim().min(1).max(128), pageToken: z.string().max(2048).optional() }),
]);

const error = (mensaje: string, estado: number) =>
  NextResponse.json({ error: mensaje }, { status: estado, headers: { "Cache-Control": "no-store" } });

/** Respaldo descargable de la clínica. SOLO el administrador activo de esa clínica (la misma política que las reglas
 * de Firestore): ni recepción, ni un cirujano dentista, ni un especialista externo, ni una baja.
 * - La persona sale del TOKEN verificado; la clínica, del cuerpo, pero se comprueba la membresía de esa persona.
 * - Cada respaldo deja constancia en `clinicAccessLog` (quién y cuándo), al pedir el índice.
 * - Un freno por persona y por hora contra descargas en bucle. */
export async function POST(req: NextRequest) {
  const sesion = await verificarSesion(req);
  if (sesion instanceof NextResponse) return sesion;

  const parsed = cuerpoSchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return error("Datos inválidos.", 400);
  const peticion = parsed.data;

  if (!(await esAdminDeClinica(sesion.uid, peticion.clinicaId))) {
    return error("Solo el administrador de la clínica puede descargar el respaldo.", 403);
  }

  try {
    if (peticion.accion === "indice") {
      if (!(await aplicarRateLimit(`respaldo_${sesion.uid}`, 6, 60))) {
        return error("Ya descargaste varios respaldos en la última hora. Espera un rato y vuelve a intentarlo.", 429);
      }
      const indice = await indiceRespaldo(peticion.clinicaId);
      await dbAdmin.collection("clinicAccessLog").add({
        ...construirRegistroAcceso({
          clinicId: peticion.clinicaId,
          accion: "descargo_respaldo",
          actorUid: sesion.uid,
          actorCorreo: sesion.email ?? undefined,
          detalle: peticion.incluyeArchivos ? "con fotografías y archivos" : "solo datos",
        }),
        en: FieldValue.serverTimestamp(),
      });
      return NextResponse.json(indice, { headers: { "Cache-Control": "no-store" } });
    }

    if (peticion.accion === "pagina") {
      const pagina = await paginaColeccion(peticion.clinicaId, peticion.coleccion, peticion.anidada, peticion.despuesDe);
      return NextResponse.json(pagina, { headers: { "Cache-Control": "no-store" } });
    }

    const archivos = await paginaArchivos(peticion.clinicaId, peticion.pageToken);
    return NextResponse.json(archivos, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("Respaldo de clínica:", e);
    return error("No se pudo leer la información de la clínica. Vuelve a intentarlo en unos minutos.", 500);
  }
}
