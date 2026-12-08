import { FieldValue } from "firebase-admin/firestore";
import { dbAdmin } from "./firebaseAdmin";
import { clinicaDelTitular } from "./clinicaTitularServer";
import { CAMPANA_ANIO_GRATIS, REFERIDOS } from "./planesConfig";
import {
  aplicaBeneficioDeLanzamiento,
  aplicarDiasPorReferido,
  type TipoCuenta,
  generarCodigoReferido,
  lugaresRestantes,
  normalizarCodigoReferido,
  puedeAplicarReferido,
  sumarDias,
} from "./anioGratis";
import { tieneCortesia, type ClinicInfo, type SuscripcionPlan } from "./patientData";

/** Año gratis y referidos, del lado del servidor. Los clientes no pueden escribir estos campos (firestore.rules
 * los protege); todo pasa por aquí con el Admin SDK y con la sesión ya verificada por la ruta que llama. */

/** Fecha de hoy en México (el servidor corre en UTC: sin esto el día cambiaría a las 6 de la tarde). */
export function hoyMexico(ahora: Date = new Date()): string {
  return ahora.toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" });
}

const REF_FUNDADORES = () => dbAdmin.collection("plataforma").doc("fundadores");

export type EstadoCupo = { activa: boolean; cupo: number; tomados: number; restantes: number };

/** Lugares ocupados que se muestran: "los primeros 300 en registrarse", así que cuenta a todos los consultorios
 * ya registrados (también quien aún no reclama su año y la cuenta del dueño de la plataforma), o los que ya
 * reclamaron si fueran más. El cupo real para otorgar el año (más abajo) sigue contándose con el contador. */
export async function estadoCupo(): Promise<EstadoCupo> {
  const snap = await REF_FUNDADORES().get();
  const reclamados = Number(snap.exists ? snap.data()?.tomados ?? 0 : 0) || 0;
  let registrados = 0;
  try {
    const [todas, deClinica] = await Promise.all([
      dbAdmin.collection("clinics").count().get(),
      dbAdmin.collection("clinics").where("tipoCuenta", "==", "clinica").count().get(),
    ]);
    // Las cuentas de clínica (plan Clínicas) no compiten por los lugares: son solo para consultorios.
    registrados = todas.data().count - deClinica.data().count;
  } catch {
    registrados = 0; // sin el conteo se muestra lo reclamado; nunca se rompe la pantalla de entrada
  }
  const tomados = Math.max(reclamados, registrados);
  const { activa, cupo } = CAMPANA_ANIO_GRATIS;
  return { activa, cupo, tomados, restantes: activa ? lugaresRestantes(cupo, tomados) : 0 };
}

export type ResultadoReclamo = "otorgado" | "ya-tenia" | "agotado" | "cerrada" | "no-aplica" | "sin-clinica" | "es-clinica";

/** Reclama un lugar del año gratis para la clínica propia de `uid`. Es idempotente: reclamar dos veces no gasta
 * dos lugares. Solo aplica a clínicas que siguen en periodo de prueba (nadie que ya paga) y sin cortesía.
 *
 * `tipoDeclarado` es lo que la cuenta eligió al registrarse. El año gratis es solo para consultorios: una cuenta que
 * se declaró "clinica" (plan Clínicas, 3 o más unidades) no lo recibe y queda registrada como tal. Una cuenta que
 * nunca lo declaró (anterior a esta pregunta) se trata como consultorio. */
export async function reclamarAnioGratis(
  uid: string,
  tipoDeclarado?: TipoCuenta
): Promise<{ estado: ResultadoReclamo; anioGratisHasta?: string }> {
  const titular = await clinicaDelTitular(uid);
  if (!titular) return { estado: "sin-clinica" };
  const clinicRef = titular.ref;
  const suscripcionRef = dbAdmin.collection("users").doc(titular.id).collection("config").doc("suscripcion");
  const cupoRef = REF_FUNDADORES();

  return dbAdmin.runTransaction(async (tx) => {
    const [clinicSnap, suscripcionSnap, cupoSnap] = await Promise.all([tx.get(clinicRef), tx.get(suscripcionRef), tx.get(cupoRef)]);
    if (!clinicSnap.exists) return { estado: "sin-clinica" as const };
    const clinic = clinicSnap.data() as ClinicInfo;
    if (clinic.ownerId !== uid) return { estado: "no-aplica" as const };
    if (clinic.anioGratisHasta) return { estado: "ya-tenia" as const, anioGratisHasta: clinic.anioGratisHasta };
    // Lo ya guardado manda: quien quedó registrado como clínica no puede cambiarlo declarándose consultorio después.
    const tipo = clinic.tipoCuenta ?? tipoDeclarado;
    if (tipo && !clinic.tipoCuenta) tx.set(clinicRef, { tipoCuenta: tipo } satisfies Partial<ClinicInfo>, { merge: true });
    if (!aplicaBeneficioDeLanzamiento({ tipoCuenta: tipo })) return { estado: "es-clinica" as const };
    if (tieneCortesia(clinic) || (clinic.estadoCuenta && clinic.estadoCuenta !== "activa")) return { estado: "no-aplica" as const };
    const suscripcion = (suscripcionSnap.exists ? suscripcionSnap.data() : {}) as Partial<SuscripcionPlan>;
    if ((suscripcion.planActivo ?? "prueba") !== "prueba" || (suscripcion.estadoSuscripcion ?? "prueba") === "activa") {
      return { estado: "no-aplica" as const };
    }
    if (!CAMPANA_ANIO_GRATIS.activa) return { estado: "cerrada" as const };

    const tomados = Number(cupoSnap.exists ? cupoSnap.data()?.tomados ?? 0 : 0) || 0;
    if (lugaresRestantes(CAMPANA_ANIO_GRATIS.cupo, tomados) <= 0) return { estado: "agotado" as const };

    const hoy = hoyMexico();
    const anioGratisHasta = sumarDias(hoy, CAMPANA_ANIO_GRATIS.dias);
    tx.set(clinicRef, { anioGratisDesde: hoy, anioGratisHasta, fundador: true } satisfies Partial<ClinicInfo>, { merge: true });
    tx.set(cupoRef, { tomados: tomados + 1 }, { merge: true });
    return { estado: "otorgado" as const, anioGratisHasta };
  });
}

// --- Referidos ----------------------------------------------------------------------------------------------

export type MiReferido = { codigo: string; activados: number; pendientes: number; diasGanados: number; topeDias: number };

/** El código de referido de la clínica de `uid`; se crea la primera vez que se pide. */
export async function miReferido(uid: string): Promise<MiReferido | null> {
  const titular = await clinicaDelTitular(uid);
  if (!titular) return null;
  const clinicRef = titular.ref;
  const clinic = (await clinicRef.get()).data() as ClinicInfo;
  if (clinic.ownerId !== uid) return null;

  let codigo = clinic.codigoReferido;
  if (!codigo) {
    for (let intento = 0; intento < 8 && !codigo; intento++) {
      const candidato = generarCodigoReferido();
      const choque = await dbAdmin.collection("clinics").where("codigoReferido", "==", candidato).limit(1).get();
      if (choque.empty) codigo = candidato;
    }
    if (!codigo) throw new Error("No se pudo generar un código de referido.");
    await clinicRef.set({ codigoReferido: codigo } satisfies Partial<ClinicInfo>, { merge: true });
  }

  const pendientesSnap = await dbAdmin.collection("referidos").where("quienInvitaId", "==", titular.id).where("estado", "==", "pendiente").get();
  return {
    codigo,
    activados: clinic.referidosActivados ?? 0,
    pendientes: pendientesSnap.size,
    diasGanados: clinic.diasGanadosReferidos ?? 0,
    topeDias: REFERIDOS.topeDiasPorReferidos,
  };
}

export type ResultadoAplicar = "aplicado" | "codigo-invalido" | "propio" | "no-aplica" | "sin-clinica";

/** La clínica recién creada de `uid` dice quién la invitó. Solo se puede una vez y solo en los primeros días. */
export async function aplicarReferido(uid: string, codigoCrudo: unknown): Promise<ResultadoAplicar> {
  const codigo = normalizarCodigoReferido(codigoCrudo);
  if (!codigo) return "codigo-invalido";

  const titular = await clinicaDelTitular(uid);
  if (!titular) return "sin-clinica";
  const clinicRef = titular.ref;
  const clinic = (await clinicRef.get()).data() as ClinicInfo;
  if (clinic.ownerId !== uid || !puedeAplicarReferido(clinic, hoyMexico())) return "no-aplica";

  const quien = await dbAdmin.collection("clinics").where("codigoReferido", "==", codigo).limit(1).get();
  if (quien.empty) return "codigo-invalido";
  const quienInvitaId = quien.docs[0].id;
  if (quienInvitaId === titular.id) return "propio";

  const referidoRef = dbAdmin.collection("referidos").doc(titular.id);
  try {
    await referidoRef.create({ invitadoId: titular.id, quienInvitaId, estado: "pendiente", creadoEl: new Date().toISOString() });
  } catch {
    return "no-aplica"; // ya existía
  }
  await clinicRef.set({ referidoPor: quienInvitaId } satisfies Partial<ClinicInfo>, { merge: true });
  return "aplicado";
}

export type ResultadoConfirmar = "activado" | "sin-paciente" | "nada" | "sin-clinica";

/** Cuando la clínica invitada ya registró su primer paciente, ambas ganan días gratis (una sola vez). */
export async function confirmarReferido(uid: string): Promise<{ estado: ResultadoConfirmar; diasGanados?: number }> {
  const titular = await clinicaDelTitular(uid);
  if (!titular) return { estado: "sin-clinica" };
  const invitadoRef = titular.ref;
  const invitado = (await invitadoRef.get()).data() as ClinicInfo;
  if (invitado.ownerId !== uid || !invitado.referidoPor || invitado.referidoActivado) return { estado: "nada" };

  const pacientes = await dbAdmin.collection("users").doc(titular.id).collection("pacientes").limit(1).get();
  if (pacientes.empty) return { estado: "sin-paciente" };

  const quienInvitaRef = dbAdmin.collection("clinics").doc(invitado.referidoPor);
  const referidoRef = dbAdmin.collection("referidos").doc(titular.id);

  return dbAdmin.runTransaction(async (tx) => {
    const [invSnap, quienSnap, refSnap] = await Promise.all([tx.get(invitadoRef), tx.get(quienInvitaRef), tx.get(referidoRef)]);
    const inv = invSnap.data() as ClinicInfo;
    if (inv.referidoActivado || !refSnap.exists || refSnap.data()?.estado !== "pendiente") return { estado: "nada" as const };
    const hoy = hoyMexico();

    // Los días por referidos son solo para consultorios: una cuenta de clínica (plan Clínicas) no los recibe, pero
    // quien la invitó sí cuenta el referido activado.
    const alInvitado = aplicaBeneficioDeLanzamiento(inv)
      ? aplicarDiasPorReferido(inv, REFERIDOS.diasParaElInvitado, hoy)
      : { anioGratisHasta: inv.anioGratisHasta ?? "", diasGanadosReferidos: inv.diasGanadosReferidos ?? 0, diasAplicados: 0 };
    tx.set(
      invitadoRef,
      {
        referidoActivado: true,
        diasGanadosReferidos: alInvitado.diasGanadosReferidos,
        ...(alInvitado.diasAplicados > 0 ? { anioGratisHasta: alInvitado.anioGratisHasta } : {}),
      } satisfies Partial<ClinicInfo>,
      { merge: true }
    );

    if (quienSnap.exists) {
      const quien = quienSnap.data() as ClinicInfo;
      const alQueInvita = aplicaBeneficioDeLanzamiento(quien)
        ? aplicarDiasPorReferido(quien, REFERIDOS.diasParaQuienInvita, hoy)
        : { anioGratisHasta: quien.anioGratisHasta ?? "", diasGanadosReferidos: quien.diasGanadosReferidos ?? 0, diasAplicados: 0 };
      tx.set(
        quienInvitaRef,
        {
          diasGanadosReferidos: alQueInvita.diasGanadosReferidos,
          // Cuenta como invitado activado aunque ya haya llegado al tope: es un dato de reconocimiento.
          referidosActivados: FieldValue.increment(1) as unknown as number,
          ...(alQueInvita.diasAplicados > 0 ? { anioGratisHasta: alQueInvita.anioGratisHasta } : {}),
        } satisfies Partial<ClinicInfo>,
        { merge: true }
      );
    }
    tx.set(referidoRef, { estado: "activado", activadoEl: new Date().toISOString() }, { merge: true });
    return { estado: "activado" as const, diasGanados: alInvitado.diasAplicados };
  });
}
