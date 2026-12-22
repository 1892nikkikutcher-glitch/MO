/** Cómo queda la lista de fotos del expediente al agregar una — pura, para probarla sin Firestore. */

import { esCampoDeUnaFoto, type CampoFotoCola } from "./colaSinConexionPuro";
import { fotosVacias, type FotoPaciente, type FotosPaciente } from "./patientData";

/** Pone la foto en el expediente. Una foto de las de "una sola" (perfil, INE) reemplaza a la anterior; las demás se
 * agregan a su lista, salvo que ya esté (un reintento no la duplica). */
export function agregarFotoALista(actual: FotosPaciente | null, campo: CampoFotoCola, foto: FotoPaciente): FotosPaciente {
  const base: FotosPaciente = { ...fotosVacias, ...(actual ?? {}) };
  if (esCampoDeUnaFoto(campo)) return { ...base, [campo]: foto };
  const lista = ((base as Record<string, unknown>)[campo] as FotoPaciente[] | undefined) ?? [];
  if (lista.some((f) => f.id === foto.id)) return base;
  return { ...base, [campo]: [...lista, foto] };
}

