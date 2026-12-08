/** Identidad de la clínica, separada de la persona que la creó.
 *
 * DOS GENERACIONES DE CLÍNICA conviven (no hay migración de datos):
 *  - HEREDADAS: el id de la clínica es el uid de quien la fundó (`clinics/{uid}`) y sus datos viven en `users/{uid}/…`.
 *  - CON IDENTIFICADOR INDEPENDIENTE: el id es aleatorio y estable; el uid del fundador no aparece en ninguna ruta.
 *    Sus datos viven en `users/{clinicId}/…`, que es solo un nombre de carpeta: la colección `users` guarda "datos
 *    de una clínica" bajo cualquier id. Cambiar de administrador no mueve ni renombra nada.
 *
 * Capa de compatibilidad: `rutaDatosClinica(id)` es EL lugar donde se decide dónde están los datos de una clínica. Hoy
 * devuelve `users/{id}` para las dos generaciones; si algún día los datos se mueven, solo cambia esta función (y el
 * campo `ubicacionDatos` de `clinics/{id}`, que la fija por clínica). Los PERMISOS nunca salen de la ruta: se resuelven
 * con la membresía vigente (`clinicMembers/{clinicId}_{uid}`) y con `clinics/{id}.ownerId`. */

const ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";

/** Id nuevo y estable para una clínica. Sin guion bajo a propósito: `clinicMembers` se llama `{clinicId}_{uid}` y las
 * reglas separan el id por ese carácter. */
export function generarIdClinica(longitud = 20): string {
  const bytes = new Uint8Array(longitud);
  globalThis.crypto.getRandomValues(bytes);
  let id = "";
  for (const b of bytes) id += ALFABETO[b % ALFABETO.length];
  return id;
}

export function esIdClinicaValido(id: string): boolean {
  return /^[A-Za-z0-9-]{1,128}$/.test(id) && !id.includes("_");
}

/** ¿Las clínicas nuevas nacen con identificador independiente? Se enciende con NEXT_PUBLIC_CLINICAS_ID_INDEPENDIENTE=1,
 * y debe encenderse SOLO después de publicar las reglas de Firestore y Storage de esta etapa. */
export function usaIdClinicaIndependiente(): boolean {
  return process.env.NEXT_PUBLIC_CLINICAS_ID_INDEPENDIENTE === "1";
}

/** Dónde viven los datos de una clínica (pacientes, agenda, expedientes, pagos, adjuntos…). */
export function rutaDatosClinica(clinicId: string | null | undefined, ubicacionDatos?: string): string {
  if (ubicacionDatos && ubicacionDatos.startsWith("users/")) return ubicacionDatos;
  return `users/${clinicId}`;
}
