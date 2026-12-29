"use client";

import { useState } from "react";
import { usePatientData } from "@/context/PatientDataContext";
import { direccionConTelefono } from "@/lib/telefonoConsultorio";
import { formatCurrency } from "@/lib/patientData";
import { sumarDias } from "@/lib/evaluacionSemanal";
import { generarCorteCajaPdf } from "@/lib/generarCorteCajaPdf";
import { descargarBlob } from "@/lib/pdfDocumento";
import { AvisoCobrosSinEnviar } from "@/components/MarcaPendiente";

const inputClass =
  "w-full rounded-lg border border-edge/10 bg-field px-3 py-2 text-sm text-ink outline-none focus:border-accent/60";

function hoyIso(): string {
  const hoy = new Date();
  return `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, "0")}-${String(hoy.getDate()).padStart(2, "0")}`;
}

export default function ReporteCorteCaja() {
  const { finanzas, pagosRealizados, recursos, clinicInfo, perfilDoctor } = usePatientData();
  const [generandoPdf, setGenerandoPdf] = useState(false);
  const [errorPdf, setErrorPdf] = useState("");
  const [fecha, setFecha] = useState(hoyIso());
  const hoy = hoyIso();
  const esHoy = fecha === hoy;

  const cobrosBrutos = finanzas.porFecha[fecha] ?? 0;
  const devolucionesMonto = finanzas.devolucionesPorFecha?.[fecha] ?? 0;
  const neto = cobrosBrutos - devolucionesMonto;
  const porForma = finanzas.porFechaYFormaPago?.[fecha] ?? {};
  const formas = Object.entries(porForma).sort((a, b) => b[1] - a[1]);
  const porMetodoDevolucion = finanzas.devolucionesPorFechaYMetodo?.[fecha] ?? {};
  const metodosDevolucion = Object.entries(porMetodoDevolucion).sort((a, b) => b[1] - a[1]);

  // El nombre del médico en un Pago es texto libre (capturado en Pagos.tsx),
  // no una referencia al id del recurso — se empareja por nombre, mismo
  // criterio que ya usa Comisiones.tsx para citas sin catálogo.
  const medicosPorNombre = new Map(recursos.filter((r) => r.tipo === "medico").map((r) => [r.nombre, r]));
  const porMedico = finanzas.porFechaYMedico?.[fecha] ?? {};
  const medicos = Object.entries(porMedico).sort((a, b) => b[1] - a[1]);

  const ultimosDias = Object.entries(finanzas.porFecha)
    .filter(([, monto]) => monto !== 0)
    .sort((a, b) => b[0].localeCompare(a[0]))
    .slice(0, 10);

  const descargarPdf = async () => {
    setGenerandoPdf(true);
    setErrorPdf("");
    try {
      const { blob, nombre } = await generarCorteCajaPdf({
        fecha,
        cobrosBrutos,
        devoluciones: devolucionesMonto,
        formas,
        metodosDevolucion,
        medicos: medicos.map(([nombreMedico, monto]) => ({ nombre: nombreMedico, monto, porcentajeComision: medicosPorNombre.get(nombreMedico)?.porcentajeComision ?? null })),
        ultimosDias,
        clinicaNombre: clinicInfo?.nombre || "",
        direccion: direccionConTelefono(perfilDoctor.direccionClinica, clinicInfo?.telefono),
        logoUrl: perfilDoctor.logoClinicaUrl,
      });
      descargarBlob(blob, nombre);
    } catch {
      setErrorPdf("No se pudo generar el PDF. Intenta de nuevo.");
    } finally {
      setGenerandoPdf(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_320px]">
      <div className="space-y-4">
        <div className="rounded-2xl border border-edge/10 bg-surface p-6">
          <label className="mb-1 block text-xs font-medium text-ink/60">Fecha del corte</label>
          {/* Mismos controles que la Agenda y el Corte diario: día anterior, día siguiente, volver a hoy y elegir fecha. */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setFecha((d) => sumarDias(d, -1))}
              aria-label="Día anterior"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-success/40 text-base text-success transition-colors hover:bg-success/10"
              style={{ boxShadow: "0 0 12px -2px rgb(var(--success-rgb) / 0.5)" }}
            >
              ‹
            </button>
            <button
              onClick={() => setFecha((d) => sumarDias(d, 1))}
              disabled={fecha >= hoy}
              aria-label="Día siguiente"
              title={fecha >= hoy ? "Hoy es el último día con cobros" : undefined}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-success/40 text-base text-success transition-colors hover:bg-success/10 disabled:cursor-not-allowed disabled:opacity-30"
              style={{ boxShadow: "0 0 12px -2px rgb(var(--success-rgb) / 0.5)" }}
            >
              ›
            </button>
            <button
              onClick={() => setFecha(hoy)}
              disabled={esHoy}
              className="rounded-lg border border-accent/40 px-3.5 py-2 text-sm font-semibold text-accent transition-colors hover:bg-accent/10 disabled:opacity-40"
            >
              Hoy
            </button>
            <input
              type="date"
              value={fecha}
              max={hoy}
              onChange={(e) => e.target.value && setFecha(e.target.value > hoy ? hoy : e.target.value)}
              aria-label="Elegir fecha"
              className={`${inputClass} max-w-[11rem]`}
            />
            <button
              onClick={descargarPdf}
              disabled={generandoPdf}
              title="Descargar el corte de este día en PDF"
              className="rounded-lg border border-edge/30 bg-field px-3.5 py-2 text-sm font-semibold text-ink/90 transition-colors hover:bg-surface2 disabled:opacity-60"
            >
              {generandoPdf ? "Generando PDF…" : "Descargar PDF"}
            </button>
            {errorPdf && <span className="text-xs text-danger">{errorPdf}</span>}
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-edge/10 bg-inset p-5">
              <div className="text-2xl font-bold text-success">{formatCurrency(cobrosBrutos)}</div>
              <div className="mt-1 text-xs uppercase tracking-wide text-ink/40">Cobros brutos</div>
            </div>
            <div className="rounded-xl border border-edge/10 bg-inset p-5">
              <div className="text-2xl font-bold text-danger">−{formatCurrency(devolucionesMonto)}</div>
              <div className="mt-1 text-xs uppercase tracking-wide text-ink/40">Devoluciones</div>
            </div>
            <div className="rounded-xl border border-accent/30 bg-accent/10 p-5">
              <div className="text-2xl font-bold text-accent">{formatCurrency(neto)}</div>
              <div className="mt-1 text-xs uppercase tracking-wide text-ink/40">Ingreso neto</div>
            </div>
          </div>

          <AvisoCobrosSinEnviar pagos={pagosRealizados} fecha={fecha} />

          {metodosDevolucion.length > 0 && (
            <div className="mt-4 space-y-2">
              <h4 className="text-xs font-semibold uppercase tracking-wide text-ink/40">Devoluciones por método</h4>
              {metodosDevolucion.map(([metodo, monto]) => (
                <div key={metodo} className="flex items-center justify-between rounded-lg border border-danger/15 bg-danger/5 px-4 py-2.5 text-sm">
                  <span className="text-ink/80">{metodo}</span>
                  <span className="flex items-center gap-2">
                    <span className="text-xs text-danger/60">
                      {devolucionesMonto > 0 ? ((monto / devolucionesMonto) * 100).toFixed(1) : "0.0"}%
                    </span>
                    <span className="font-semibold text-danger">−{formatCurrency(monto)}</span>
                  </span>
                </div>
              ))}
            </div>
          )}

          {formas.length === 0 ? (
            <p className="mt-4 text-sm text-ink/40">
              {cobrosBrutos > 0
                ? "Este total incluye pagos registrados antes de activarse el desglose por forma de pago — los pagos nuevos sí aparecerán desglosados aquí."
                : "No hay pagos registrados en esta fecha."}
            </p>
          ) : (
            <div className="mt-4 space-y-2">
              <h4 className="text-xs font-semibold uppercase tracking-wide text-ink/40">
                Desglose por forma de pago
              </h4>
              {formas.map(([forma, monto]) => (
                <div
                  key={forma}
                  className="flex items-center justify-between rounded-lg border border-edge/10 bg-inset px-4 py-2.5 text-sm"
                >
                  <span className="text-ink/80">{forma}</span>
                  <span className="flex items-center gap-2">
                    <span className="text-xs text-ink/40">
                      {cobrosBrutos > 0 ? ((monto / cobrosBrutos) * 100).toFixed(1) : "0.0"}%
                    </span>
                    <span className="font-semibold text-ink">{formatCurrency(monto)}</span>
                  </span>
                </div>
              ))}
            </div>
          )}

          {medicos.length > 0 && (
            <div className="mt-4 space-y-2">
              <h4 className="text-xs font-semibold uppercase tracking-wide text-ink/40">Desglose por médico</h4>
              <p className="text-[11px] text-ink/40">
                El % es su comisión (cuánto pagarle), no su parte del total del día — se configura en
                Agenda → Recursos.
              </p>
              {medicos.map(([nombreMedico, monto]) => {
                const recurso = medicosPorNombre.get(nombreMedico);
                const pct = recurso?.porcentajeComision;
                return (
                  <div
                    key={nombreMedico}
                    className="rounded-lg border border-edge/10 bg-inset px-4 py-2.5 text-sm"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-ink/80">{nombreMedico}</span>
                      <span className="font-semibold text-ink">{formatCurrency(monto)}</span>
                    </div>
                    {pct != null ? (
                      <div className="mt-1 flex items-center justify-between text-xs">
                        <span className="text-ink/40">Comisión ({pct}%)</span>
                        <span className="font-semibold text-accent">{formatCurrency((monto * pct) / 100)}</span>
                      </div>
                    ) : (
                      <p className="mt-1 text-[11px] text-ink/30">
                        {recurso
                          ? "Sin % de comisión configurado — edítalo en Agenda → Recursos."
                          : "Sin un recurso registrado con este nombre exacto en Agenda → Recursos."}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <div className="rounded-2xl border border-edge/10 bg-surface p-5">
        <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-ink/50">
          Últimos días con cobros
        </h3>
        {ultimosDias.length === 0 ? (
          <p className="text-xs text-ink/30">Aún no hay pagos registrados.</p>
        ) : (
          <>
            <div className="space-y-1.5">
              {ultimosDias.map(([iso, monto]) => (
                <button
                  key={iso}
                  onClick={() => setFecha(iso)}
                  className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm transition-colors hover:bg-inset ${
                    iso === fecha ? "bg-accent/10 text-accent" : "text-ink/70"
                  }`}
                >
                  <span>{iso}</span>
                  <span className="font-semibold">{formatCurrency(monto)}</span>
                </button>
              ))}
            </div>
            <div className="mt-2 flex items-center justify-between border-t border-edge/10 px-3 pt-2.5 text-sm">
              <span className="font-semibold text-ink/60">Total</span>
              <span className="font-bold text-ink">
                {formatCurrency(ultimosDias.reduce((suma, [, monto]) => suma + monto, 0))}
              </span>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
