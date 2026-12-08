"use client";

import { useState } from "react";
import { auth } from "@/lib/firebase";
import { formatearCodigoUnion, normalizarCodigoUnion } from "@/lib/unionClinica";
import { manejarCambioNombre } from "@/lib/textoNombre";

const inputClass =
  "w-full rounded-lg border border-edge/10 bg-field px-3 py-2 text-sm text-ink placeholder-ink/30 outline-none focus:border-accent/60";

/** Pedir unirse a una clínica con su código (o con el QR/liga, que ya trae el código). No da acceso: manda una
 * solicitud que un administrador de esa clínica tiene que aprobar. */
export default function UnirseAClinicaDialog({
  codigoInicial,
  nombreInicial,
  onCerrar,
}: {
  codigoInicial?: string;
  nombreInicial?: string;
  onCerrar: () => void;
}) {
  const [codigo, setCodigo] = useState(codigoInicial ? formatearCodigoUnion(codigoInicial) : "");
  const [nombre, setNombre] = useState(nombreInicial ?? "");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState("");
  const [resultado, setResultado] = useState<{ estado: string; nombreClinica: string } | null>(null);

  const codigoValido = normalizarCodigoUnion(codigo) !== null;

  async function enviar() {
    if (!codigoValido || enviando) return;
    setEnviando(true);
    setError("");
    try {
      const token = await auth.currentUser?.getIdToken();
      const res = await fetch("/api/clinicas/solicitar-union", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token ?? ""}` },
        body: JSON.stringify({ codigo, nombre: nombre.trim() || undefined }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "No se pudo enviar la solicitud.");
      setResultado({ estado: data.estado, nombreClinica: data.nombreClinica });
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo enviar la solicitud.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-sm rounded-2xl border border-edge/10 bg-modal p-6">
        {resultado ? (
          <>
            <h3 className="text-base font-semibold text-ink">
              {resultado.estado === "ya_activo" ? "Ya perteneces a esta clínica" : "Solicitud enviada"}
            </h3>
            <p className="mt-2 text-sm text-ink/70">
              {resultado.estado === "ya_activo"
                ? `Ya eres parte de ${resultado.nombreClinica}. Usa «Cambiar de clínica» para entrar.`
                : `Un administrador de ${resultado.nombreClinica} tiene que aprobar tu solicitud y elegir tu rol. Mientras tanto no tienes acceso a sus datos. En cuanto la aprueben, cierra sesión y vuelve a entrar para verla.`}
            </p>
            <button
              onClick={onCerrar}
              className="mt-6 w-full rounded-lg border border-accent/60 bg-accent/15 py-2.5 text-sm font-semibold text-accent"
            >
              Entendido
            </button>
          </>
        ) : (
          <>
            <h3 className="text-base font-semibold text-ink">Unirme a una clínica</h3>
            <p className="mt-1 text-sm text-ink/60">
              Escribe el código que te dio el administrador de la clínica. Te pondrá en espera hasta que apruebe tu acceso.
            </p>
            <label className="mt-4 block text-xs text-ink/60">
              Código de la clínica
              <input
                value={codigo}
                onChange={(e) => setCodigo(e.target.value.toUpperCase())}
                placeholder="ABCD-EFGH"
                autoCapitalize="characters"
                className={`mt-1 ${inputClass} font-mono tracking-widest`}
              />
            </label>
            <label className="mt-3 block text-xs text-ink/60">
              Tu nombre (para que te reconozcan)
              <input
                value={nombre}
                onChange={(e) => manejarCambioNombre(e, setNombre)}
                placeholder="Nombre completo"
                className={`mt-1 ${inputClass}`}
              />
            </label>
            {error && <p className="mt-3 text-xs text-danger">{error}</p>}
            <div className="mt-5 flex gap-3">
              <button
                onClick={onCerrar}
                className="flex-1 rounded-lg border border-edge/15 py-2.5 text-sm font-semibold text-ink/80 hover:bg-surface"
              >
                Cancelar
              </button>
              <button
                onClick={enviar}
                disabled={!codigoValido || enviando}
                className="flex-1 rounded-lg border border-accent/60 bg-accent/15 py-2.5 text-sm font-semibold text-accent disabled:cursor-not-allowed disabled:opacity-40"
              >
                {enviando ? "Enviando…" : "Enviar solicitud"}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
