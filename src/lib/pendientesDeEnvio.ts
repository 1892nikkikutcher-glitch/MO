/** Qué pagos y citas de este dispositivo todavía no llegan al servidor (`hasPendingWrites` de Firestore).
 *
 * Vive aparte de los registros a propósito: si la marca fuera un campo del pago o de la cita, la sincronización por
 * diferencias la terminaría guardando en la base de datos. Cada suscripción (`origen`) reporta sus pendientes y los
 * reemplaza completos en cada foto. */
export type TipoPendiente = "pago" | "cita";

/** Con internet la confirmación llega en menos de un segundo: antes de este plazo no se marca nada, para que la
 * etiqueta no parpadee en cada guardado. */
export const PLAZO_PARA_MARCAR_MS = 1500;

const porOrigen = new Map<string, Set<string>>();
const visibles = new Set<string>();
const temporizadores = new Map<string, ReturnType<typeof setTimeout>>();
const oyentes = new Set<() => void>();

const clave = (tipo: TipoPendiente, id: string) => `${tipo}:${id}`;
const sigueReportada = (c: string) => [...porOrigen.values()].some((s) => s.has(c));
const avisar = () => oyentes.forEach((o) => o());

export function anotarPendientesDeEnvio(tipo: TipoPendiente, origen: string, ids: Iterable<string>): void {
  const nuevas = new Set([...ids].map((id) => clave(tipo, id)));
  const anteriores = porOrigen.get(origen) ?? new Set<string>();
  if (nuevas.size > 0) porOrigen.set(origen, nuevas);
  else porOrigen.delete(origen);

  for (const c of nuevas) {
    if (visibles.has(c) || temporizadores.has(c)) continue;
    temporizadores.set(
      c,
      setTimeout(() => {
        temporizadores.delete(c);
        visibles.add(c);
        avisar();
      }, PLAZO_PARA_MARCAR_MS)
    );
  }

  let cambio = false;
  for (const c of anteriores) {
    // El mismo pago llega por dos colecciones (la del paciente y la del reporte): solo se quita si ninguna lo reporta.
    if (nuevas.has(c) || sigueReportada(c)) continue;
    clearTimeout(temporizadores.get(c));
    temporizadores.delete(c);
    if (visibles.delete(c)) cambio = true;
  }
  if (cambio) avisar();
}

export function estaPendienteDeEnvio(tipo: TipoPendiente, id: string): boolean {
  return visibles.has(clave(tipo, id));
}

export function suscribirPendientesDeEnvio(oyente: () => void): () => void {
  oyentes.add(oyente);
  return () => oyentes.delete(oyente);
}

/** Los ids de una foto de Firestore que aún no confirma el servidor. */
export function idsSinConfirmar(docs: readonly { id: string; metadata: { hasPendingWrites: boolean } }[]): string[] {
  return docs.filter((d) => d.metadata.hasPendingWrites).map((d) => d.id);
}
