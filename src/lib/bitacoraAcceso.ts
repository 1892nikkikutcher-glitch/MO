/** Bitácora de accesos de la clínica (`clinicAccessLog`): quién aprobó, cambió o revocó el acceso de alguien, cuándo y
 * en qué clínica. Solo se agregan registros (las reglas de Firestore no dejan editarlos ni borrarlos) y solo los lee el
 * administrador de esa clínica. Aquí vive la parte pura: armar el registro y redactarlo en español. */

export type AccionAcceso =
  | "invito"
  | "acepto_invitacion"
  | "solicito_union"
  | "aprobo"
  | "rechazo"
  | "cambio_rol"
  | "cambio_permisos"
  | "asigno_casos"
  | "desactivo"
  | "reactivo"
  | "elimino"
  | "transfirio_administracion"
  | "descargo_respaldo";

export type RegistroBitacoraAcceso = {
  id?: string;
  clinicId: string;
  accion: AccionAcceso;
  /** Persona a quien se le cambió el acceso. */
  objetivoUid?: string;
  objetivoNombre?: string;
  objetivoCorreo?: string;
  rolAnterior?: string;
  rolNuevo?: string;
  /** Quien hizo el cambio (el uid sale siempre de la sesión: las reglas lo exigen). */
  actorUid: string;
  actorCorreo?: string;
  /** Hora del servidor: `serverTimestamp()` al escribir, Timestamp de Firestore al leer. */
  en?: unknown;
  detalle?: string;
};

type DatosRegistro = Omit<RegistroBitacoraAcceso, "id" | "en">;

/** Arma el registro sin campos `undefined` (Firestore los rechaza). La hora la agrega quien escribe. */
export function construirRegistroAcceso(datos: DatosRegistro): DatosRegistro {
  const limpio: Record<string, unknown> = {};
  for (const [clave, valor] of Object.entries(datos)) {
    if (valor !== undefined && valor !== null && valor !== "") limpio[clave] = valor;
  }
  return limpio as DatosRegistro;
}

const VERBO: Record<AccionAcceso, string> = {
  invito: "invitó a",
  acepto_invitacion: "aceptó la invitación de",
  solicito_union: "solicitó unirse:",
  aprobo: "aprobó el acceso de",
  rechazo: "rechazó la solicitud de",
  cambio_rol: "cambió el rol de",
  cambio_permisos: "cambió los permisos de",
  asigno_casos: "cambió los casos asignados a",
  desactivo: "desactivó el acceso de",
  reactivo: "reactivó el acceso de",
  elimino: "eliminó el registro de",
  transfirio_administracion: "transfirió la administración a",
  descargo_respaldo: "descargó un respaldo de la clínica",
};

export const etiquetaAccionAcceso: Record<AccionAcceso, string> = {
  invito: "Invitación",
  acepto_invitacion: "Invitación aceptada",
  solicito_union: "Solicitud de unión",
  aprobo: "Acceso aprobado",
  rechazo: "Solicitud rechazada",
  cambio_rol: "Cambio de rol",
  cambio_permisos: "Cambio de permisos",
  asigno_casos: "Casos asignados",
  desactivo: "Acceso desactivado",
  reactivo: "Acceso reactivado",
  elimino: "Registro eliminado",
  transfirio_administracion: "Administración transferida",
  descargo_respaldo: "Respaldo descargado",
};

/** "Dra. Ana desactivó el acceso de Luis (luis@correo.com)" — el nombre del actor sale del correo si no hay otro dato. */
export function describirRegistroAcceso(r: Pick<RegistroBitacoraAcceso, "accion" | "actorCorreo" | "actorUid" | "objetivoNombre" | "objetivoCorreo" | "rolAnterior" | "rolNuevo" | "detalle">): string {
  const actor = r.actorCorreo || r.actorUid;
  // Esta acción no se aplica a nadie: solo dice quién la hizo y, en el detalle, qué incluyó.
  if (r.accion === "descargo_respaldo") return `${actor} ${VERBO.descargo_respaldo}${r.detalle ? ` — ${r.detalle}` : ""}`;
  const objetivo = [r.objetivoNombre, r.objetivoCorreo ? `(${r.objetivoCorreo})` : ""].filter(Boolean).join(" ") || "una persona";
  const rol = r.rolAnterior && r.rolNuevo ? `: ${r.rolAnterior} → ${r.rolNuevo}` : r.rolNuevo ? `: ${r.rolNuevo}` : "";
  const detalle = r.detalle ? ` — ${r.detalle}` : "";
  return `${actor} ${VERBO[r.accion]} ${objetivo}${rol}${detalle}`;
}

/** Convierte lo que llega de Firestore (Timestamp), un ISO o un Date en Date; null si todavía no tiene hora (escritura local pendiente). */
export function fechaDeRegistroAcceso(en: unknown): Date | null {
  if (!en) return null;
  if (en instanceof Date) return en;
  if (typeof en === "object" && en !== null && "toDate" in en && typeof (en as { toDate: unknown }).toDate === "function") {
    return (en as { toDate: () => Date }).toDate();
  }
  if (typeof en === "string") {
    const d = new Date(en);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}
