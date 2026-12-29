/** Alertas del lado del celular: activar, apagar y avisar al servidor de un cambio en una cita. */
import { app, auth } from "./firebase";
import { avisoPorCambioDeCita, type TipoAviso } from "./avisosPuro";
import { toISODate } from "./agendaHelpers";
import type { CitaAgenda } from "./patientData";

const CLAVE_TOKEN = "mo:avisos-token";
/** Llave pública «Web Push» del proyecto (consola de Firebase → Configuración → Cloud Messaging). */
const LLAVE_WEB_PUSH = process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY ?? "";

export type EstadoAvisos = "sin-configurar" | "no-soportado" | "bloqueado" | "apagado" | "encendido";

function leerToken(): string | null {
  try {
    return localStorage.getItem(CLAVE_TOKEN);
  } catch {
    return null;
  }
}

export function estadoDeAvisos(): EstadoAvisos {
  if (!LLAVE_WEB_PUSH) return "sin-configurar";
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return "no-soportado";
  if (Notification.permission === "denied") return "bloqueado";
  return Notification.permission === "granted" && leerToken() ? "encendido" : "apagado";
}

async function llamar(ruta: string, cuerpo: Record<string, unknown>): Promise<void> {
  const idToken = await auth.currentUser?.getIdToken();
  if (!idToken) throw new Error("Sin sesión");
  const r = await fetch(ruta, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` },
    body: JSON.stringify(cuerpo),
  });
  if (!r.ok) throw new Error(((await r.json().catch(() => ({}))) as { error?: string }).error ?? "No se pudo conectar.");
}

async function registroDeAvisos(): Promise<ServiceWorkerRegistration> {
  const registro = await navigator.serviceWorker.register("/sw-avisos.js", { scope: "/avisos-mo/" });
  const nuevo = registro.installing ?? registro.waiting;
  if (!registro.active && nuevo) {
    await new Promise<void>((listo) => {
      const revisar = () => nuevo.state === "activated" && listo();
      nuevo.addEventListener("statechange", revisar);
      revisar();
    });
  }
  return registro;
}

/** Pide permiso (debe llamarse desde un toque de la persona) y da de alta este celular. */
export async function activarAvisos(clinicaId: string): Promise<void> {
  if ((await Notification.requestPermission()) !== "granted") throw new Error("No diste permiso para las notificaciones.");
  const { getMessaging, getToken } = await import("firebase/messaging");
  const token = await getToken(getMessaging(app), { vapidKey: LLAVE_WEB_PUSH, serviceWorkerRegistration: await registroDeAvisos() });
  await llamar("/api/avisos/dispositivo", { clinicaId, token, accion: "alta" });
  localStorage.setItem(CLAVE_TOKEN, token);
}

/** Se usa también al cerrar sesión: sin señal no se puede avisar al servidor, pero el permiso local se olvida. */
export async function apagarAvisos(): Promise<void> {
  const token = leerToken();
  if (!token) return;
  localStorage.removeItem(CLAVE_TOKEN);
  await llamar("/api/avisos/dispositivo", { token, accion: "baja" });
}

const MAXIMO_DE_UNA_VEZ = 5;
const enviadosHacePoco = new Set<string>();

/** Recibe los cambios de la agenda y manda las alertas cuando el servidor de datos ya los confirmó. Sin conexión, la
 * confirmación llega al reconectar (si MO sigue abierto). Una importación o un borrado masivo no avisa. */
export function avisarCambiosDeCitas(clinicaId: string, cambios: { antes?: CitaAgenda; despues: CitaAgenda; guardado: Promise<boolean> }[]): void {
  const hoy = toISODate(new Date());
  const avisos = cambios.flatMap((c) => {
    const tipo: TipoAviso | null = avisoPorCambioDeCita(c.antes, c.despues, hoy);
    return tipo ? [{ ...c, tipo }] : [];
  });
  if (avisos.length === 0 || cambios.length > MAXIMO_DE_UNA_VEZ * 10) return;
  // Una serie de citas repetidas avisa una sola vez.
  const series = new Set<string>();
  const unicos = avisos.filter((a) => {
    const serie = a.despues.recurrenciaId;
    if (!serie) return true;
    const clave = `${a.tipo}:${serie}`;
    if (series.has(clave)) return false;
    series.add(clave);
    return true;
  });
  if (unicos.length > MAXIMO_DE_UNA_VEZ) return;
  for (const { despues, guardado, tipo } of unicos) {
    // React puede repetir el mismo cambio: un solo aviso por cita y tipo en 10 s.
    const clave = `${clinicaId}:${despues.id}:${tipo}`;
    if (enviadosHacePoco.has(clave)) continue;
    enviadosHacePoco.add(clave);
    setTimeout(() => enviadosHacePoco.delete(clave), 10_000);
    void guardado
      .then((ok) => (ok ? llamar("/api/avisos/cita", { clinicaId, citaId: despues.id, tipo, tokenPropio: leerToken() }) : undefined))
      .catch((err) => console.warn("No se pudo mandar la alerta de la cita", err));
  }
}
