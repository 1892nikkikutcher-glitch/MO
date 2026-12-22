/** Lo que hace falta para subir una foto que esperó conexión: el archivo a Storage y, hasta que ya está arriba, su
 * registro en el expediente. El registro se agrega con una transacción sobre el documento `fotos/datos` (no con la
 * lista que este dispositivo tenía en memoria), para no pisar fotos que otro dispositivo agregó mientras tanto. */

import { doc, runTransaction, type Firestore } from "firebase/firestore";
import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { storage } from "./firebase";
import { rutaDatosClinica } from "@/lib/clinicaId";
import type { CampoFotoCola } from "./colaSinConexionPuro";
import { agregarFotoALista } from "./fotosListaPura";
import type { FotoPaciente, FotosPaciente } from "./patientData";

/** Sube el archivo a su ruta fija (subirlo dos veces lo reemplaza por lo mismo) y devuelve su dirección de descarga. */
export async function subirArchivoDeFoto(path: string, blob: Blob): Promise<string> {
  const storageRef = ref(storage, path);
  await uploadBytes(storageRef, blob, { contentType: blob.type || "image/jpeg" });
  return getDownloadURL(storageRef);
}

export async function agregarFotoAlExpediente(
  db: Firestore,
  clinicUid: string,
  patientId: string,
  campo: CampoFotoCola,
  foto: FotoPaciente
): Promise<void> {
  const refDoc = doc(db, `${rutaDatosClinica(clinicUid)}/pacientes/${patientId}/fotos/datos`);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(refDoc);
    const actual = snap.exists() ? (snap.data() as FotosPaciente) : null;
    const nueva = agregarFotoALista(actual, campo, foto);
    if (snap.exists()) tx.update(refDoc, { [campo]: (nueva as Record<string, unknown>)[campo] as never });
    else tx.set(refDoc, nueva);
  });
}
