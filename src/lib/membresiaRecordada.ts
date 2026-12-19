import type { MembresiaConClinica } from "@/lib/patientData";

/** Respaldo local de la membresía de clínica de esta persona (modo sin conexión).
 *
 * Al abrir MO se consulta a qué clínica pertenece la sesión. Sin internet esa consulta puede tardar o volver vacía
 * desde la caché, y NUNCA debe tomarse como "esta persona no tiene clínica" (eso crearía una clínica nueva y vacía).
 * Con este respaldo MO abre con lo último que sí se confirmó en el servidor y, al volver la señal, se revalida.
 *
 * Es información de la propia persona (su rol, su clínica y sus permisos), guardada en su dispositivo. La lectura es
 * defensiva: cualquier cosa que no tenga la forma esperada se descarta, porque localStorage puede haberse editado o
 * corrompido y de esto depende qué pantalla se muestra. */

/** Segundos que MO espera la lectura real antes de abrir con lo recordado. Con señal normal la lectura tarda
 * menos de un segundo; con señal mala conviene abrir pronto con lo recordado y revalidar después. */
export const ESPERA_ANTES_DE_USAR_RECORDADA_MS = 6000;

type AlmacenLectura = Pick<Storage, "getItem">;
type AlmacenEscritura = Pick<Storage, "setItem">;

export function claveMembresiasRecordadas(authUid: string): string {
  return `mo_membresias_${authUid}`;
}

export function guardarMembresiasRecordadas(
  almacen: AlmacenEscritura | null,
  authUid: string,
  membresias: MembresiaConClinica[]
): void {
  if (!almacen || !authUid || membresias.length === 0) return;
  try {
    almacen.setItem(claveMembresiasRecordadas(authUid), JSON.stringify(membresias));
  } catch {
    // Modo privado o almacenamiento lleno: se sigue sin respaldo, nunca debe tronar la sesión.
  }
}

export function leerMembresiasRecordadas(almacen: AlmacenLectura | null, authUid: string): MembresiaConClinica[] {
  if (!almacen || !authUid) return [];
  let crudo: string | null;
  try {
    crudo = almacen.getItem(claveMembresiasRecordadas(authUid));
  } catch {
    return [];
  }
  if (!crudo) return [];
  let valor: unknown;
  try {
    valor = JSON.parse(crudo);
  } catch {
    return [];
  }
  if (!Array.isArray(valor)) return [];
  return valor.filter((m): m is MembresiaConClinica => {
    if (!m || typeof m !== "object") return false;
    const x = m as Record<string, unknown>;
    return (
      typeof x.clinicId === "string" &&
      x.clinicId.length > 0 &&
      x.uid === authUid && // solo la membresía de ESTA sesión, nunca la de otra persona que usó el dispositivo
      typeof x.role === "string" &&
      x.role.length > 0 &&
      x.status === "active"
    );
  });
}

/** Una lectura de membresías es INCIERTA cuando vino vacía desde la caché local (el servidor no respondió) o falló.
 * Solo una respuesta vacía confirmada por el servidor significa de verdad "esta persona no tiene clínica". */
export function lecturaDeMembresiasEsIncierta(entrada: { huboError: boolean; vacia: boolean; desdeCache: boolean }): boolean {
  if (entrada.huboError) return true;
  return entrada.vacia && entrada.desdeCache;
}
