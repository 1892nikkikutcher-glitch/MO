import { NextRequest, NextResponse } from "next/server";
import { dbAdmin, authAdmin } from "@/lib/firebaseAdmin";
import { verificarAdmin } from "@/lib/adminAuth";
import { avisarAnioGratisAConsultorio } from "@/lib/avisoAnioGratisServer";
import type { ClinicInfo, ClinicMember, SuscripcionPlan, SugerenciaPlataforma, PlanId } from "@/lib/patientData";

type Params = { params: Promise<{ clinicId: string }> };

/** Vista de detalle de una clínica — información administrativa y conteos
 * de USO (números), nunca nombres, teléfonos ni diagnósticos de pacientes. */
export async function GET(req: NextRequest, { params }: Params) {
  const sesion = await verificarAdmin(req);
  if (sesion instanceof NextResponse) return sesion;
  const { clinicId } = await params;

  const clinicSnap = await dbAdmin.collection("clinics").doc(clinicId).get();
  if (!clinicSnap.exists) {
    return NextResponse.json({ error: "No existe esa clínica." }, { status: 404 });
  }
  const clinic = clinicSnap.data() as ClinicInfo;

  const [suscripcionSnap, membersSnap, sugerenciasSnap, pacientesSnap, citasSnap, recursosSnap] =
    await Promise.all([
      dbAdmin.collection("users").doc(clinicId).collection("config").doc("suscripcion").get(),
      dbAdmin.collection("clinicMembers").where("clinicId", "==", clinicId).get(),
      // Sin orderBy aquí a propósito — combinado con el where("clinicId") pediría
      // un índice compuesto en Firestore; el volumen por clínica es chico, así
      // que se ordena en memoria más abajo.
      dbAdmin.collection("sugerenciasPlataforma").where("clinicId", "==", clinicId).get(),
      dbAdmin.collection("users").doc(clinicId).collection("pacientes").count().get(),
      dbAdmin.collection("users").doc(clinicId).collection("citas").count().get(),
      dbAdmin.collection("users").doc(clinicId).collection("recursos").count().get(),
    ]);

  const mesActualISO = new Date().toISOString().slice(0, 7);
  const citasEsteMesSnap = await dbAdmin
    .collection("users")
    .doc(clinicId)
    .collection("citas")
    .where("fecha", ">=", `${mesActualISO}-01`)
    .where("fecha", "<=", `${mesActualISO}-31`)
    .count()
    .get();

  let ultimoAcceso: string | null = null;
  let correoOwner = "";
  try {
    const userRecord = await authAdmin.getUser(clinic.ownerId);
    ultimoAcceso = userRecord.metadata.lastSignInTime ?? null;
    correoOwner = userRecord.email ?? "";
  } catch {
    ultimoAcceso = null;
  }

  const suscripcion = (suscripcionSnap.exists ? suscripcionSnap.data() : {}) as Partial<SuscripcionPlan>;

  return NextResponse.json({
    id: clinicId,
    ...clinic,
    // correoContacto puede venir vacío si nunca se llenó a mano — el correo
    // de inicio de sesión (Firebase Auth) siempre existe como respaldo.
    correoContacto: clinic.correoContacto || correoOwner,
    suscripcion: {
      planActivo: suscripcion.planActivo ?? "prueba",
      estadoSuscripcion: suscripcion.estadoSuscripcion ?? "prueba",
      origenSuscripcion: suscripcion.origenSuscripcion ?? "manual",
      stripeStatus: suscripcion.stripeStatus ?? null,
    },
    ultimoAcceso,
    miembros: membersSnap.docs.map((d) => d.data() as ClinicMember),
    sugerencias: (sugerenciasSnap.docs.map((d) => ({ id: d.id, ...d.data() })) as SugerenciaPlataforma[]).sort(
      (a, b) => b.fecha.localeCompare(a.fecha)
    ),
    uso: {
      pacientes: pacientesSnap.data().count,
      citasTotales: citasSnap.data().count,
      citasEsteMes: citasEsteMesSnap.data().count,
      recursos: recursosSnap.data().count,
    },
  });
}

/** Acciones administrativas sobre una clínica. `suspender`/`reactivar` son
 * el mecanismo PRINCIPAL para revocar/restaurar acceso (ver DELETE abajo
 * para por qué no se usa borrar el registro con ese fin). */
export async function PATCH(req: NextRequest, { params }: Params) {
  const sesion = await verificarAdmin(req);
  if (sesion instanceof NextResponse) return sesion;
  const { clinicId } = await params;

  const body = await req.json();
  const accion = body.accion;

  if (accion === "suspender" || accion === "reactivar") {
    await dbAdmin
      .collection("clinics")
      .doc(clinicId)
      .set({ estadoCuenta: accion === "suspender" ? "suspendida" : "activa" } satisfies Partial<ClinicInfo>, {
        merge: true,
      });
    return NextResponse.json({ ok: true });
  }

  if (accion === "editar-plan") {
    const planesValidos: PlanId[] = ["prueba", "consultorio", "clinicas"];
    const estadosValidos = ["prueba", "activa", "atrasada", "cancelada"];
    const planActivo = body.planActivo;
    const estadoSuscripcion = body.estadoSuscripcion;
    if (!planesValidos.includes(planActivo) || !estadosValidos.includes(estadoSuscripcion)) {
      return NextResponse.json({ error: "Plan o estado inválido." }, { status: 400 });
    }
    // Se marca "manual" siempre aquí — si la clínica tiene una suscripción
    // real de Stripe, el próximo evento del webhook vuelve a tomar el
    // control y sobreescribe esto (ver src/app/api/stripe/webhook/route.ts).
    await dbAdmin
      .collection("users")
      .doc(clinicId)
      .collection("config")
      .doc("suscripcion")
      .set(
        { planActivo, estadoSuscripcion, origenSuscripcion: "manual" } satisfies Partial<SuscripcionPlan>,
        { merge: true }
      );
    return NextResponse.json({ ok: true });
  }

  // Cortesía: acceso sin pagar que se salta el periodo de prueba (ver tieneCortesia en patientData.ts).
  // Se guarda en clinics/{id}, así que no la pisa el webhook de Stripe ni "Editar plan".
  if (accion === "otorgar-cortesia" || accion === "quitar-cortesia") {
    const otorgar = accion === "otorgar-cortesia";
    const nota = typeof body.nota === "string" ? body.nota.trim().slice(0, 200) : "";
    const hoy = new Date();
    const hoyIso = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, "0")}-${String(hoy.getDate()).padStart(2, "0")}`;
    const datos: Partial<ClinicInfo> = otorgar
      ? { cortesia: true, cortesiaDesde: hoyIso, cortesiaNota: nota }
      : { cortesia: false, cortesiaNota: "" };
    await dbAdmin.collection("clinics").doc(clinicId).set(datos, { merge: true });
    return NextResponse.json({ ok: true });
  }

  // Avisa por correo de la promoción del año gratis a este consultorio (botón «Avisar» del Panel de Superadministrador).
  if (accion === "avisar-anio-gratis") {
    try {
      const r = await avisarAnioGratisAConsultorio(clinicId);
      if (r.estado === "enviado") return NextResponse.json({ ok: true, correo: r.correo });
      const mensajes = {
        "no-puede-recibir": "Este consultorio ya no puede reclamar el año gratis (ya lo tiene, paga, tiene cortesía, es clínica o su cuenta no está activa).",
        "sin-correo": "Este consultorio no tiene un correo al que enviar el aviso.",
        "sin-clinica": "No existe esa clínica.",
      } as const;
      return NextResponse.json({ error: mensajes[r.estado] }, { status: r.estado === "sin-clinica" ? 404 : 409 });
    } catch (e) {
      return NextResponse.json({ error: e instanceof Error ? e.message : "No se pudo enviar el aviso." }, { status: 500 });
    }
  }

  if (accion === "otorgar-fundadora") {
    const hasta = new Date();
    hasta.setDate(hasta.getDate() + 90);
    await dbAdmin
      .collection("clinics")
      .doc(clinicId)
      .set(
        { planConectaId: "clinica_fundadora", fundadoraHasta: hasta.toISOString() } satisfies Partial<ClinicInfo>,
        { merge: true }
      );
    return NextResponse.json({ ok: true, fundadoraHasta: hasta.toISOString() });
  }

  return NextResponse.json({ error: "Acción no reconocida." }, { status: 400 });
}

/** Acción SECUNDARIA — borra únicamente el registro de la clínica en la
 * plataforma (`clinics/{clinicId}` + sus `clinicMembers`), para dar de baja
 * definitivamente a alguien que ya no es cliente. NO borra
 * `users/{clinicId}/**` (pacientes, citas, presupuestos, historia clínica
 * siguen intactos) — para revocar acceso sin perder esos datos, usar
 * Suspender (PATCH con accion "suspender"), que es el mecanismo principal. */
export async function DELETE(req: NextRequest, { params }: Params) {
  const sesion = await verificarAdmin(req);
  if (sesion instanceof NextResponse) return sesion;
  const { clinicId } = await params;

  const membersSnap = await dbAdmin.collection("clinicMembers").where("clinicId", "==", clinicId).get();
  const batch = dbAdmin.batch();
  membersSnap.docs.forEach((d) => batch.delete(d.ref));
  batch.delete(dbAdmin.collection("clinics").doc(clinicId));
  await batch.commit();

  return NextResponse.json({ ok: true });
}
