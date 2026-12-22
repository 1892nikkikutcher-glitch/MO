/** Subir una foto con o sin conexión: con conexión sube y devuelve el registro (igual que antes); sin conexión — o si
 * la subida falla por la red — guarda el archivo en la cola del dispositivo y devuelve la foto como "pendiente". El
 * llamador NO debe guardar una foto pendiente en el expediente: la cola lo hace sola cuando el archivo ya está arriba. */

import { agregarTarea } from "./colaSinConexion";
import { clasificarErrorDeCola, type CampoFotoCola, type TareaFoto } from "./colaSinConexionPuro";
import { prepararFotoPaciente, subirFotoPreparada } from "./fotosPaciente";
import type { FotoPaciente } from "./patientData";
import { enLineaAhora } from "./useEstadoConexion";

export type ResultadoSubidaFoto =
  | { pendiente: false; foto: FotoPaciente }
  | { pendiente: true; foto: FotoPaciente; tareaId: string };

export const idTareaDeFoto = (fotoId: string) => `foto-${fotoId}`;

export async function subirOEncolarFoto(args: {
  clinicUid: string;
  uid: string;
  patientId: string;
  /** Carpeta de Storage (`extraorales`, `ine`, `perfil`…). */
  carpeta: string;
  /** Dónde queda en el expediente. */
  campo: CampoFotoCola;
  file: File;
  opciones?: { maxLado?: number; calidad?: number };
  /** Datos que van junto con la foto (vista, tipo, nota). */
  extra?: Partial<Pick<FotoPaciente, "tipo" | "nota" | "vista">>;
}): Promise<ResultadoSubidaFoto> {
  const { blob, registro } = await prepararFotoPaciente(args.clinicUid, args.patientId, args.carpeta, args.file, args.opciones);
  const completo = { ...registro, ...args.extra };

  const encolar = async (): Promise<ResultadoSubidaFoto> => {
    const tarea: TareaFoto = {
      id: idTareaDeFoto(completo.id),
      tipo: "foto",
      clinicUid: args.clinicUid,
      uid: args.uid,
      creadoEn: Date.now(),
      estado: "pendiente",
      intentos: 0,
      proximoIntento: 0,
      patientId: args.patientId,
      campo: args.campo,
      blob,
      registro: completo,
    };
    await agregarTarea(tarea);
    return { pendiente: true, foto: { ...completo, url: "" }, tareaId: tarea.id };
  };

  if (!enLineaAhora()) return encolar();
  try {
    const foto = await subirFotoPreparada(blob, completo);
    return { pendiente: false, foto };
  } catch (err) {
    if (clasificarErrorDeCola(err) === "red") return encolar();
    throw err;
  }
}
