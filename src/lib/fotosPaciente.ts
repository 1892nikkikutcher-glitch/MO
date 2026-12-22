import { ref, uploadBytes, getDownloadURL, deleteObject } from "firebase/storage";
import { storage } from "./firebase";
import type { FotoPaciente } from "./patientData";
import { rutaDatosClinica } from "@/lib/clinicaId";

/** Reescala una imagen a un lado máximo razonable (por default pensado
 * para que una identificación oficial o una foto clínica se sigan
 * pudiendo leer con detalle, a diferencia de los 240px usados para logos
 * pequeños en imagenLogo.ts) y la comprime a JPEG — evita subir fotos de
 * cámara de celular de 4000px+ tal cual, sin sacrificar legibilidad. */
function reescalarImagen(file: File, maxLado = 1600, calidad = 0.85): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const escala = Math.min(1, maxLado / Math.max(img.width, img.height));
      const w = Math.round(img.width * escala);
      const h = Math.round(img.height * escala);
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("No se pudo procesar la imagen."));
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error("No se pudo procesar la imagen."))),
        "image/jpeg",
        calidad
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("No se pudo leer la imagen."));
    };
    img.src = url;
  });
}

/** Firebase Storage reintenta solo internamente hasta ~2 minutos antes de
 * rechazar una subida atorada (ej. bucket sin crear, sin conexión) — sin
 * este límite propio, el botón se queda en "Subiendo…" ese tiempo entero
 * sin avisar nada. */
function conTimeout<T>(promesa: Promise<T>, ms: number, mensaje: string): Promise<T> {
  return Promise.race([
    promesa,
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error(mensaje)), ms)),
  ]);
}

/** La foto ya reescalada y con el registro que tendrá en el expediente (menos la dirección de descarga, que solo se
 * conoce al subirla). Separado de la subida para poder guardar el archivo en la cola si no hay conexión. */
export async function prepararFotoPaciente(
  clinicUid: string,
  patientId: string,
  carpeta: string,
  file: File,
  opciones?: { maxLado?: number; calidad?: number }
): Promise<{ blob: Blob; registro: Omit<FotoPaciente, "url"> }> {
  const blob = await reescalarImagen(file, opciones?.maxLado, opciones?.calidad);
  const nombreArchivo = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
  const path = `${rutaDatosClinica(clinicUid)}/pacientes/${patientId}/fotos/${carpeta}/${nombreArchivo}`;
  return {
    blob,
    registro: { id: nombreArchivo, path, name: file.name, fecha: new Date().toISOString() },
  };
}

/** Sube una foto ya preparada a Storage y devuelve el registro completo, listo para el expediente. */
export async function subirFotoPreparada(blob: Blob, registro: Omit<FotoPaciente, "url">): Promise<FotoPaciente> {
  const storageRef = ref(storage, registro.path);
  await conTimeout(
    uploadBytes(storageRef, blob, { contentType: "image/jpeg" }),
    20000,
    "No se pudo subir la foto (tardó demasiado). Verifica tu conexión — si el problema sigue, es posible que Firebase Storage todavía no esté activado en la cuenta."
  );
  const url = await getDownloadURL(storageRef);
  return { ...registro, url };
}

/** Sube una foto de paciente a Storage (reescalada) y devuelve el registro
 * listo para guardar en Firestore. `carpeta` agrupa por tipo (ej. "perfil",
 * "extraorales", "intraorales", "ine") dentro del árbol del paciente. */
export async function subirFotoPaciente(
  clinicUid: string,
  patientId: string,
  carpeta: string,
  file: File,
  opciones?: { maxLado?: number; calidad?: number }
): Promise<FotoPaciente> {
  const { blob, registro } = await prepararFotoPaciente(clinicUid, patientId, carpeta, file, opciones);
  return subirFotoPreparada(blob, registro);
}

/** Borra el archivo del Storage — si ya no existe (ej. doble clic) no
 * truena, para que la limpieza del registro en Firestore siga adelante.
 *
 * YA NO SE LLAMA al quitar una foto del expediente: ese flujo conserva el
 * archivo y manda el registro a la Papelera (ver archivarYQuitarFoto en
 * papeleraFirestore.ts). Se deja reservada para una eventual purga
 * definitiva de la Papelera, que hoy no existe a propósito. */
export async function borrarFotoPaciente(foto: FotoPaciente): Promise<void> {
  try {
    await deleteObject(ref(storage, foto.path));
  } catch (err) {
    console.error(`No se pudo borrar ${foto.path} de Storage`, err);
  }
}
