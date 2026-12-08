"use client";

/** Página pública de invitación de MO Conecta — fuera del Dashboard a
 * propósito (quien la abre puede no tener cuenta todavía). Autocontenida:
 * su propio mini inicio de sesión/registro, en vez de reusar page.tsx, para
 * no tener que hacer ida y vuelta a "/" y perder el token en el camino. Sin
 * recursos externos, Referrer-Policy: no-referrer (next.config.ts). */

import { use, useEffect, useState } from "react";
import { onAuthStateChanged, signOut, type User } from "firebase/auth";
import { auth } from "@/lib/firebase";
import { estadoInvitacionApi, obtenerInvitacionPublicaApi, reclamarInvitacionApi } from "@/lib/conectaApi";
import { AutenticacionInline, Shell, VerificarCorreo, botonPrimario } from "@/components/conecta/InvitacionComun";

type InvitacionPublica = {
  remitenteNombre: string;
  destinatarioNombre: string | null;
  canal: string;
  estado: "activa" | "reclamada" | "vencida" | "cancelada";
};

export default function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const [invitacion, setInvitacion] = useState<InvitacionPublica | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setCheckingSession(false);
    });
    return unsub;
  }, []);

  useEffect(() => {
    obtenerInvitacionPublicaApi(token)
      .then(setInvitacion)
      .catch((err) => setError(err instanceof Error ? err.message : "Invitación no encontrada."))
      .finally(() => setCargando(false));
  }, [token]);

  if (cargando || checkingSession) {
    return <Shell>Cargando invitación…</Shell>;
  }

  if (error || !invitacion) {
    return <Shell error>{error ?? "Invitación no encontrada."}</Shell>;
  }

  if (invitacion.estado !== "activa") {
    const mensaje = {
      reclamada: "Esta invitación ya fue utilizada.",
      vencida: "Esta invitación venció.",
      cancelada: "Esta invitación fue cancelada.",
    }[invitacion.estado];
    return <Shell error>{mensaje}</Shell>;
  }

  return (
    <Shell>
      <p className="text-ink/70">
        <strong className="text-ink">{invitacion.remitenteNombre}</strong> te envió una interconsulta odontológica
        segura mediante MO.
      </p>
      <p className="mt-1 text-xs text-ink/40">
        Por privacidad, la información clínica solo estará disponible después de identificarte.
      </p>

      <div className="mt-6">
        {!user && <AutenticacionInline />}
        {user && !user.emailVerified && (
          <VerificarCorreo user={user} renderListo={() => <ReclamarInvitacion token={token} />} />
        )}
        {user && user.emailVerified && <ReclamarInvitacion token={token} />}
      </div>
    </Shell>
  );
}

type Vista =
  | { tipo: "cargando" }
  | { tipo: "ninguna" }
  | { tipo: "pendiente" }
  | { tipo: "rechazada" }
  | { tipo: "aprobada"; interconsultaId: string | null; abiertos: number; pendientes: number };

/** Cada cuánto se vuelve a preguntar si ya hubo respuesta mientras la pantalla sigue abierta. */
const MS_REVISAR_RESPUESTA = 20_000;

function ReclamarInvitacion({ token }: { token: string }) {
  const [reclamando, setReclamando] = useState(false);
  const [vista, setVista] = useState<Vista>({ tipo: "cargando" });
  const [error, setError] = useState<string | null>(null);

  // Al abrir (o reabrir) el enlace se consulta qué pasó con esta cuenta: así la pantalla refleja el resultado en vez de
  // volver a empezar. No pide ni cambia nada.
  async function consultar(): Promise<Vista> {
    try {
      const e = await estadoInvitacionApi(token);
      if (e.estado === "aprobada") return { tipo: "aprobada", interconsultaId: e.interconsultaId, abiertos: e.abiertos, pendientes: e.pendientes };
      if (e.estado === "pendiente") return { tipo: "pendiente" };
      if (e.estado === "rechazada") return { tipo: "rechazada" };
    } catch {
      // Sin respuesta del servidor se ofrece el botón de siempre.
    }
    return { tipo: "ninguna" };
  }

  useEffect(() => {
    let vivo = true;
    void consultar().then((v) => vivo && setVista(v));
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  useEffect(() => {
    if (vista.tipo !== "pendiente") return;
    const t = setInterval(() => void consultar().then((v) => setVista((actual) => (actual.tipo === "pendiente" ? v : actual))), MS_REVISAR_RESPUESTA);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vista.tipo, token]);

  async function reclamar() {
    setReclamando(true);
    setError(null);
    try {
      const r = await reclamarInvitacionApi(token);
      if (r.tipo === "acceso_otorgado") {
        setVista({ tipo: "aprobada", interconsultaId: r.interconsultaId, abiertos: (r.adicionales ?? 0) + 1, pendientes: 0 });
      } else if (r.tipo === "solicitud_rechazada") {
        setVista({ tipo: "rechazada" });
      } else {
        setVista({ tipo: "pendiente" });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo reclamar la invitación.");
    } finally {
      setReclamando(false);
    }
  }

  if (vista.tipo === "cargando") return <p className="text-sm text-ink/50">Revisando tu invitación…</p>;

  if (vista.tipo === "aprobada") {
    const enlace = vista.interconsultaId ? `/?conecta=${encodeURIComponent(vista.interconsultaId)}` : "/";
    return (
      <div className="space-y-2">
        <p className="text-sm font-medium text-success">Acceso aprobado</p>
        <p className="text-xs text-ink/60">
          {vista.abiertos > 1 ? `Ya puedes ver estos ${vista.abiertos} casos en MO.` : "Ya puedes ver este caso en MO."}
          {vista.pendientes > 0 ? ` Otros ${vista.pendientes} siguen pendientes de aprobación.` : ""}
        </p>
        <a href={enlace} className={`${botonPrimario} block w-full text-center`}>
          Abrir interconsulta
        </a>
      </div>
    );
  }
  if (vista.tipo === "pendiente") {
    return (
      <div className="space-y-3">
        <p className="text-sm text-warning">
          Tu solicitud está pendiente de aprobación. Te avisaremos aquí cuando haya una respuesta.
        </p>
        <p className="text-xs text-ink/50">
          Tu identidad no coincide exactamente con la que el remitente registró, así que a quien envió el caso le llegó un
          aviso para aprobarte. Puedes entrar a MO mientras tanto: en cuanto lo apruebe, verás tu aviso en la campana.
        </p>
        <a href="/" className={`${botonPrimario} block w-full text-center`}>
          Ir a MO
        </a>
        <button onClick={() => signOut(auth)} className="w-full text-center text-xs text-ink/50 hover:text-ink/80">
          ¿Esta invitación era para otra cuenta tuya? Cierra sesión e identifícate de nuevo
        </button>
      </div>
    );
  }
  if (vista.tipo === "rechazada") {
    return (
      <div className="space-y-3">
        <p className="text-sm text-danger">Tu solicitud de acceso no fue aprobada.</p>
        <p className="text-xs text-ink/50">
          Si crees que es un error, pide a quien te envió el caso que te lo mande de nuevo con tu correo de MO.
        </p>
        <a href="/" className={`${botonPrimario} block w-full text-center`}>
          Ir a MO
        </a>
        <button onClick={() => signOut(auth)} className="w-full text-center text-xs text-ink/50 hover:text-ink/80">
          ¿Esta invitación era para otra cuenta tuya? Cierra sesión e identifícate de nuevo
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {error && <p className="text-sm text-danger">{error}</p>}
      <button onClick={reclamar} disabled={reclamando} className={`${botonPrimario} w-full`}>
        {reclamando ? "Reclamando…" : "Reclamar interconsulta"}
      </button>
    </div>
  );
}
