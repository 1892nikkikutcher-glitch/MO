import type { DocumentReference } from "firebase-admin/firestore";
import { dbAdmin } from "./firebaseAdmin";

/** La clínica de la que `uid` es el titular registrado (`clinics/{id}.ownerId`), sin suponer que su id sea su uid.
 *
 * - Clínicas heredadas: el id de la clínica ES el uid de quien la creó (`clinics/{uid}`); se resuelve con una lectura.
 * - Clínicas con identificador independiente: el id es otro; se busca por `ownerId`. Si la persona es titular de
 *   varias, se toma la más antigua (la primera que creó), que es la de su cuenta.
 *
 * Lo usan las operaciones de la CUENTA del titular (año gratis, referidos, contacto), que antes asumían `clinics/{uid}`.
 * Los permisos nunca salen de aquí: se resuelven con la membresía vigente (`clinicMembers`). */
export async function clinicaDelTitular(uid: string): Promise<{ id: string; ref: DocumentReference } | null> {
  const directa = await dbAdmin.collection("clinics").doc(uid).get();
  if (directa.exists && (directa.data() as { ownerId?: string }).ownerId === uid) {
    return { id: uid, ref: directa.ref };
  }
  const propias = await dbAdmin.collection("clinics").where("ownerId", "==", uid).get();
  if (propias.empty) return null;
  const masAntigua = [...propias.docs].sort((a, b) => {
    const fa = String((a.data() as { creadoEl?: string }).creadoEl ?? "");
    const fb = String((b.data() as { creadoEl?: string }).creadoEl ?? "");
    return fa.localeCompare(fb) || a.id.localeCompare(b.id);
  })[0];
  return { id: masAntigua.id, ref: masAntigua.ref };
}
