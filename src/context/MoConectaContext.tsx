"use client";

/** Contexto de MO Conecta — SOLO lecturas en tiempo real de lo que el
 * usuario ya puede ver según firestore.rules (perfil propio, directorio,
 * casos donde es participante, sus afiliaciones). Toda escritura pasa por
 * `conectaApi.ts` (rutas de servidor) — este contexto nunca llama
 * `setDoc`/`updateDoc` directo (ver §1 del plan de seguridad de MO Conecta:
 * "el cliente nunca escribe ninguna colección de MO Conecta"). */

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { collection, doc, onSnapshot, query, where, type Unsubscribe } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useNovedadesConecta } from "@/lib/useNovedadesConecta";
import { useNotificacionesConecta } from "@/lib/useNotificacionesConecta";
import type { Novedad } from "@/lib/novedadesConecta";
import type { NotificacionConecta } from "@/lib/notificacionesConecta";
import type { AfiliacionClinica, Interconsulta, PerfilProfesionalPrivado, PerfilProfesionalPublico } from "@/lib/moConecta";

export type PacientePreseleccionado = { patientId: string; patientName: string };

type MoConectaContextValue = {
  uid: string;
  perfilPublico: PerfilProfesionalPublico | null;
  perfilPrivado: PerfilProfesionalPrivado | null;
  directorio: PerfilProfesionalPublico[];
  misAfiliaciones: AfiliacionClinica[];
  misCasos: Interconsulta[];
  casosEnviados: Interconsulta[];
  casosRecibidos: Interconsulta[];
  cargando: boolean;
  /** Paciente elegido desde Expediente (botón "Solicitar interconsulta") para
   * saltar directo al directorio con el paciente ya decidido, en vez de
   * tener que volver a buscarlo dentro del wizard. */
  pacientePreseleccionado: PacientePreseleccionado | null;
  prepararInterconsulta: (patientId: string, patientName: string) => void;
  limpiarPacientePreseleccionado: () => void;
  /** Caso elegido desde Expediente (pestaña "MO Conecta") para abrirlo
   * directo en la sala del caso, en vez de tener que buscarlo dentro de la
   * lista de interconsultas — mismo patrón que pacientePreseleccionado. */
  interconsultaPreseleccionada: string | null;
  verInterconsulta: (interconsultaId: string, paciente: PacientePreseleccionado) => void;
  /** Deja un caso listo para abrirse en MO Conecta sin limitar el módulo a un paciente (desde un aviso o un enlace). */
  prepararAperturaDeInterconsulta: (interconsultaId: string) => void;
  limpiarInterconsultaPreseleccionada: () => void;
  /** Si MO Conecta se abre DESDE el expediente de un paciente, solo se ve lo de
   * ese paciente. Lo fija el expediente (al solicitar o abrir un caso) y
   * MoConecta lo toma una sola vez al montar: entrar después desde el menú
   * muestra el módulo completo. */
  alcanceDeExpediente: PacientePreseleccionado | null;
  limpiarAlcanceDeExpediente: () => void;
  /** Lo que los colegas hicieron con lo que enviaste/compartiste desde la última
   * vez que lo viste (ver novedadesConecta.ts). */
  novedades: Novedad[];
  marcarNovedadesVistas: () => void;
  /** Avisos de la campana (solicitudes de acceso a interconsultas): generales, sin datos clínicos. */
  notificaciones: NotificacionConecta[];
  notificacionesSinLeer: number;
  marcarNotificacionLeida: (id: string) => Promise<void>;
};

const MoConectaContext = createContext<MoConectaContextValue | null>(null);

export function MoConectaProvider({ uid, children }: { uid: string; children: ReactNode }) {
  const [perfilPublico, setPerfilPublico] = useState<PerfilProfesionalPublico | null>(null);
  const [perfilPrivado, setPerfilPrivado] = useState<PerfilProfesionalPrivado | null>(null);
  const [directorio, setDirectorio] = useState<PerfilProfesionalPublico[]>([]);
  const [misAfiliaciones, setMisAfiliaciones] = useState<AfiliacionClinica[]>([]);
  const [misCasos, setMisCasos] = useState<Interconsulta[]>([]);
  const [cargandoPerfil, setCargandoPerfil] = useState(true);
  const [cargandoCasos, setCargandoCasos] = useState(true);
  const [pacientePreseleccionado, setPacientePreseleccionado] = useState<PacientePreseleccionado | null>(null);
  const [interconsultaPreseleccionada, setInterconsultaPreseleccionada] = useState<string | null>(null);
  const [alcanceDeExpediente, setAlcanceDeExpediente] = useState<PacientePreseleccionado | null>(null);

  useEffect(() => {
    if (!uid) return;
    const unsubs: Unsubscribe[] = [];

    const conError = (nombre: string) => (err: unknown) =>
      console.error(`MoConecta: listener "${nombre}" falló @ ${new Date().toISOString()}`, err);

    unsubs.push(
      onSnapshot(
        doc(db, "perfilesProfesionalesPublicos", uid),
        (snap) => {
          setPerfilPublico(snap.exists() ? (snap.data() as PerfilProfesionalPublico) : null);
          setCargandoPerfil(false);
        },
        conError("perfilPublico")
      )
    );
    unsubs.push(
      onSnapshot(
        doc(db, "perfilesProfesionalesPrivados", uid),
        (snap) => {
          setPerfilPrivado(snap.exists() ? (snap.data() as PerfilProfesionalPrivado) : null);
        },
        conError("perfilPrivado")
      )
    );
    unsubs.push(
      onSnapshot(
        query(collection(db, "perfilesProfesionalesPublicos"), where("activoEnDirectorio", "==", true)),
        (snap) => {
          setDirectorio(snap.docs.map((d) => d.data() as PerfilProfesionalPublico));
        },
        conError("directorio")
      )
    );
    unsubs.push(
      onSnapshot(
        query(collection(db, "afiliaciones"), where("uid", "==", uid)),
        (snap) => {
          setMisAfiliaciones(snap.docs.map((d) => d.data() as AfiliacionClinica));
        },
        conError("afiliaciones")
      )
    );
    unsubs.push(
      onSnapshot(
        query(collection(db, "interconsultas"), where("participantesAutorizados", "array-contains", uid)),
        (snap) => {
          setMisCasos(snap.docs.map((d) => d.data() as Interconsulta));
          setCargandoCasos(false);
        },
        conError("interconsultas")
      )
    );

    return () => unsubs.forEach((u) => u());
  }, [uid]);

  const casosEnviados = misCasos.filter((c) => c.odontologoRemitenteUid === uid);
  const casosRecibidos = misCasos.filter((c) => c.odontologoRemitenteUid !== uid);
  const { novedades, marcarVistas: marcarNovedadesVistas } = useNovedadesConecta(uid, casosEnviados, directorio);
  const { notificaciones, sinLeer: notificacionesSinLeer, marcarLeida: marcarNotificacionLeida } = useNotificacionesConecta(uid);

  return (
    <MoConectaContext.Provider
      value={{
        uid,
        perfilPublico,
        perfilPrivado,
        directorio,
        misAfiliaciones,
        misCasos,
        casosEnviados,
        casosRecibidos,
        cargando: cargandoPerfil || cargandoCasos,
        pacientePreseleccionado,
        prepararInterconsulta: (patientId, patientName) => {
          setPacientePreseleccionado({ patientId, patientName });
          setAlcanceDeExpediente({ patientId, patientName });
        },
        limpiarPacientePreseleccionado: () => setPacientePreseleccionado(null),
        interconsultaPreseleccionada,
        verInterconsulta: (interconsultaId, paciente) => {
          setInterconsultaPreseleccionada(interconsultaId);
          setAlcanceDeExpediente(paciente);
        },
        prepararAperturaDeInterconsulta: (interconsultaId) => {
          setInterconsultaPreseleccionada(interconsultaId);
          setAlcanceDeExpediente(null);
        },
        alcanceDeExpediente,
        limpiarAlcanceDeExpediente: () => setAlcanceDeExpediente(null),
        novedades,
        marcarNovedadesVistas,
        notificaciones,
        notificacionesSinLeer,
        marcarNotificacionLeida,
        limpiarInterconsultaPreseleccionada: () => setInterconsultaPreseleccionada(null),
      }}
    >
      {children}
    </MoConectaContext.Provider>
  );
}

export function useMoConecta() {
  const ctx = useContext(MoConectaContext);
  if (!ctx) throw new Error("useMoConecta debe usarse dentro de MoConectaProvider");
  return ctx;
}
