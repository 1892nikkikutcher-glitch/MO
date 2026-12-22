"use client";

import { useState } from "react";
import FirmaCanvas from "@/components/FirmaCanvas";
import { usePatientData } from "@/context/PatientDataContext";
import { actualizarTarea, quitarTarea } from "@/lib/colaSinConexion";
import { textoDePendientes, type TareaDevolucion, type TareaFoto } from "@/lib/colaSinConexionPuro";
import { dataUrlABlob, subirFirmaRecepcionDevolucion } from "@/lib/firmaRecepcionDevolucion";
import { formatCurrency } from "@/lib/patientData";
import { useColaDeEstaCuenta } from "@/lib/useColaSinConexion";

const contenedor =
  "sticky inset-x-0 top-0 z-[94] flex flex-col gap-1.5 px-3 py-2 text-xs print:hidden";

/** Lo que espera (o resolvió) en la cola de este dispositivo, arriba y en toda la app:
 *  - pendientes: devoluciones por confirmar y fotos por subir, con la advertencia de no entregar dinero;
 *  - confirmadas: la devolución ya está en el servidor — ya se puede entregar el dinero (y recabar la firma);
 *  - rechazadas: el servidor no la aceptó; se explica por qué y qué no cambió. Nada se descarta solo. */
export default function AvisoColaPendientes() {
  const { clinicUid, miUid } = usePatientData();
  const { tareas, resumen } = useColaDeEstaCuenta(clinicUid, miUid);
  const [firmando, setFirmando] = useState<TareaDevolucion | null>(null);

  if (tareas.length === 0) return null;

  const confirmadas = tareas.filter((t): t is TareaDevolucion => t.tipo === "devolucion" && t.estado === "confirmada");
  const devolucionesRechazadas = tareas.filter((t): t is TareaDevolucion => t.tipo === "devolucion" && t.estado === "rechazada");
  const fotosRechazadas = tareas.filter((t): t is TareaFoto => t.tipo === "foto" && t.estado === "rechazada");
  const hayPendientes = resumen.sinEnviar > 0;

  return (
    <div role="status" data-aviso="cola" className={contenedor}>
      {hayPendientes && (
        <div data-cola="pendientes" className="rounded-lg bg-warning px-3 py-2 text-center font-semibold text-black">
          <span>⏳ Pendiente de enviar: {textoDePendientes(resumen)}</span>
          {resumen.devolucionesPendientes > 0 && (
            <span className="block font-normal">
              No entregues el dinero de una devolución hasta que aparezca confirmada: todavía no mueve el saldo del paciente
              ni el corte de caja.
            </span>
          )}
        </div>
      )}

      {confirmadas.map((t) => (
        <div
          key={t.id}
          data-cola="confirmada"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-success/40 bg-success/15 px-3 py-2 text-ink"
        >
          <span>
            ✓ <strong>Devolución confirmada:</strong> {formatCurrency(t.input.monto)} a {t.patientName}. Ya puedes entregar el
            dinero.
            {t.ultimoError && <span className="block text-ink/70">Revisa el saldo del paciente: {t.ultimoError}</span>}
          </span>
          <span className="flex gap-2">
            {t.input.metodo === "efectivo" && (
              <button
                onClick={() => setFirmando(t)}
                className="rounded-md border border-success/50 px-2.5 py-1 font-semibold text-success hover:bg-success/10"
              >
                Firma de recibido
              </button>
            )}
            <button onClick={() => void quitarTarea(t.id)} className="rounded-md border border-edge/20 px-2.5 py-1 font-semibold text-ink/70 hover:bg-surface">
              Entendido
            </button>
          </span>
        </div>
      ))}

      {devolucionesRechazadas.map((t) => (
        <div
          key={t.id}
          role="alert"
          data-cola="devolucion-rechazada"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-danger/50 bg-danger/15 px-3 py-2 text-ink"
        >
          <span>
            <strong>No se pudo confirmar la devolución</strong> de {formatCurrency(t.input.monto)} a {t.patientName}:{" "}
            {t.ultimoError || "el servidor no la aceptó"}
            <span className="block text-ink/70">
              No se registró: el saldo del paciente y el corte de caja no cambiaron. Revisa el pago y, si procede, regístrala
              de nuevo. Si ya entregaste el dinero, avísale al administrador.
            </span>
          </span>
          <button onClick={() => void quitarTarea(t.id)} className="rounded-md border border-danger/50 px-2.5 py-1 font-semibold hover:bg-danger/10">
            Entendido
          </button>
        </div>
      ))}

      {fotosRechazadas.map((t) => (
        <div
          key={t.id}
          role="alert"
          data-cola="foto-rechazada"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-danger/50 bg-danger/15 px-3 py-2 text-ink"
        >
          <span>
            <strong>No se pudo subir la foto</strong> «{t.registro.name}»: {t.ultimoError || "el servidor no la aceptó"}
            <span className="block text-ink/70">Sigue guardada en este dispositivo hasta que decidas.</span>
          </span>
          <span className="flex gap-2">
            <button
              onClick={() => void actualizarTarea(t.id, { estado: "pendiente", intentos: 0, proximoIntento: 0, ultimoError: undefined })}
              className="rounded-md border border-danger/50 px-2.5 py-1 font-semibold hover:bg-danger/10"
            >
              Reintentar
            </button>
            <button onClick={() => void quitarTarea(t.id)} className="rounded-md border border-edge/20 px-2.5 py-1 font-semibold text-ink/70 hover:bg-surface">
              Descartar
            </button>
          </span>
        </div>
      ))}

      {firmando && clinicUid && (
        <FirmaDeRecibido
          clinicUid={clinicUid}
          tarea={firmando}
          onListo={() => {
            void quitarTarea(firmando.id);
            setFirmando(null);
          }}
          onCerrar={() => setFirmando(null)}
        />
      )}
    </div>
  );
}

/** La firma de acuse de una devolución en efectivo que esperó conexión: se pide hasta que ya está confirmada (el dinero
 * no se entrega antes), con el mismo guardado que el diálogo de devolución. */
function FirmaDeRecibido({
  clinicUid,
  tarea,
  onListo,
  onCerrar,
}: {
  clinicUid: string;
  tarea: TareaDevolucion;
  onListo: () => void;
  onCerrar: () => void;
}) {
  const { agregarFirmaRecepcionDevolucion } = usePatientData();
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");

  const guardar = async (dataUrl: string) => {
    setGuardando(true);
    setError("");
    try {
      const blob = await dataUrlABlob(dataUrl);
      const { path, url } = await subirFirmaRecepcionDevolucion(clinicUid, tarea.patientId, tarea.devolucionId, blob);
      await agregarFirmaRecepcionDevolucion(tarea.patientId, tarea.devolucionId, tarea.input.pagoOrigenId, path, url);
      onListo();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar la firma. Intenta de nuevo.");
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[130] flex items-center justify-center bg-black/70 p-4" role="dialog" aria-modal="true" data-dialogo="firma-recibido">
      <div className="w-full max-w-md space-y-3 rounded-2xl border border-edge/10 bg-modal p-6">
        <h2 className="text-base font-semibold text-ink">Firma de recibido</h2>
        <p className="text-xs text-ink/60">
          {tarea.patientName} · {formatCurrency(tarea.input.monto)}. Solo confirma que el dinero fue recibido, no implica
          renuncia de derechos.
        </p>
        {error && <p className="text-xs text-danger">{error}</p>}
        <FirmaCanvas etiqueta="Firma de quien recibe" onCancel={onCerrar} onSave={guardar} />
        {guardando && <p className="text-xs text-ink/40">Guardando firma…</p>}
      </div>
    </div>
  );
}
