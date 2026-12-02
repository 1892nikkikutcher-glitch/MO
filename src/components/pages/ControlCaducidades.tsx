"use client";

import { useState } from "react";
import { usePatientData } from "@/context/PatientDataContext";
import { estadoCaducidad, type ArticuloCaducidad } from "@/lib/depositoDental";
import ConfirmarEliminar from "@/components/ConfirmarEliminar";

/** Control de caducidades de cementos y medicamentos. Es una sola lista (`articulosCaducidad`) que se ve
 * igual en Proveedores → Depósito Dental y en Inventario → Material: lo que se anota en un lado aparece
 * en el otro. */

const inputClass =
  "w-full rounded-lg border border-edge/10 bg-field px-3 py-2 text-sm text-ink placeholder-ink/30 outline-none focus:border-accent/60";

const estadoCaducidadEstilos: Record<string, string> = {
  vigente: "bg-success/10 text-success",
  "por-vencer": "bg-accent/10 text-accent",
  caducado: "bg-danger/10 text-danger",
};

const estadoCaducidadLabel: Record<string, string> = {
  vigente: "Vigente",
  "por-vencer": "Por vencer",
  caducado: "Caducado",
};

function TrashIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2m2 0-1 14a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1L5 6h14Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function AgregarCaducidadDialog({
  onClose,
  onAdd,
}: {
  onClose: () => void;
  onAdd: (data: Omit<ArticuloCaducidad, "id" | "creadoEn">) => void;
}) {
  const [nombre, setNombre] = useState("");
  const [lote, setLote] = useState("");
  const [fechaCaducidad, setFechaCaducidad] = useState("");

  const puedeGuardar = nombre.trim().length > 0 && fechaCaducidad.length > 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-sm rounded-2xl border border-edge/10 bg-modal p-6">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-base font-semibold text-ink">Agregar Producto</h3>
          <button
            onClick={onClose}
            className="flex h-7 w-7 items-center justify-center rounded-full text-ink/50 hover:bg-surface hover:text-ink"
          >
            ✕
          </button>
        </div>
        <div className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-ink/60">Cemento o medicamento</label>
            <input
              type="text"
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              placeholder="Ej. Cemento de ionómero de vidrio"
              className={inputClass}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-ink/60">Lote (opcional)</label>
            <input type="text" value={lote} onChange={(e) => setLote(e.target.value)} className={inputClass} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-ink/60">Fecha de caducidad</label>
            <input
              type="date"
              value={fechaCaducidad}
              onChange={(e) => setFechaCaducidad(e.target.value)}
              className={inputClass}
            />
          </div>
        </div>
        <div className="mt-6 flex justify-end gap-3">
          <button
            onClick={onClose}
            className="rounded-lg border border-edge/15 px-4 py-2 text-sm font-semibold text-ink/80 transition-colors hover:bg-surface"
          >
            Cancelar
          </button>
          <button
            onClick={() => puedeGuardar && onAdd({ nombre: nombre.trim(), lote: lote.trim(), fechaCaducidad })}
            disabled={!puedeGuardar}
            className="rounded-lg border border-accent/60 bg-accent/15 px-5 py-2 text-sm font-semibold text-accent transition-opacity hover:bg-accent/25 disabled:opacity-40"
          >
            Guardar
          </button>
        </div>
      </div>
    </div>
  );
}

export default function ControlCaducidades() {
  const { articulosCaducidad, setArticulosCaducidad } = usePatientData();
  const [showCaducidad, setShowCaducidad] = useState(false);
  const [caducidadAEliminar, setCaducidadAEliminar] = useState<ArticuloCaducidad | null>(null);

  return (
    <div className="space-y-4 rounded-2xl border border-edge/10 bg-surface p-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold uppercase tracking-wide text-ink/60">Control de Caducidades</h3>
          <p className="mt-1 text-xs text-ink/40">Fechas de caducidad de cementos y medicamentos, para cambiarlos a tiempo.</p>
        </div>
        <button
          onClick={() => setShowCaducidad(true)}
          className="rounded-lg border border-accent/50 bg-accent/10 px-4 py-2 text-xs font-semibold text-accent transition-colors hover:bg-accent/20"
          style={{ boxShadow: "0 0 12px -2px rgb(var(--accent-rgb) / 0.5)" }}
        >
          + Agregar Producto
        </button>
      </div>

      {articulosCaducidad.length === 0 ? (
        <div className="rounded-xl border border-dashed border-edge/15 p-8 text-center text-sm text-ink/30">
          No hay productos con fecha de caducidad registrada.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-edge/10">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-edge/10 text-xs uppercase tracking-wide text-ink/40">
                <th className="px-4 py-3 font-medium">Producto</th>
                <th className="px-4 py-3 font-medium">Lote</th>
                <th className="px-4 py-3 font-medium">Fecha de caducidad</th>
                <th className="px-4 py-3 font-medium">Estado</th>
                <th className="px-4 py-3 text-right font-medium">Acción</th>
              </tr>
            </thead>
            <tbody>
              {[...articulosCaducidad]
                .sort((a, b) => a.fechaCaducidad.localeCompare(b.fechaCaducidad))
                .map((a) => {
                  const estado = estadoCaducidad(a.fechaCaducidad);
                  return (
                    <tr key={a.id} className="border-b border-edge/5 last:border-0">
                      <td className="px-4 py-3 text-ink/80">{a.nombre}</td>
                      <td className="px-4 py-3 text-ink/60">{a.lote || "—"}</td>
                      <td className="px-4 py-3 text-ink/60">{a.fechaCaducidad}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${estadoCaducidadEstilos[estado]}`}
                        >
                          {estadoCaducidadLabel[estado]}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          onClick={() => setCaducidadAEliminar(a)}
                          title="Eliminar"
                          className="ml-auto flex h-7 w-7 items-center justify-center rounded-full border border-danger/20 text-danger/50 transition-colors hover:border-danger/60 hover:text-danger"
                        >
                          <TrashIcon />
                        </button>
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      )}

      {showCaducidad && (
        <AgregarCaducidadDialog
          onClose={() => setShowCaducidad(false)}
          onAdd={(data) => {
            const nuevo: ArticuloCaducidad = {
              id: `c${Date.now()}`,
              creadoEn: new Date().toISOString(),
              ...data,
            };
            setArticulosCaducidad((prev) => [nuevo, ...prev]);
            setShowCaducidad(false);
          }}
        />
      )}

      {caducidadAEliminar && (
        <ConfirmarEliminar
          titulo="¿Eliminar este producto?"
          mensaje={`Vas a eliminar "${caducidadAEliminar.nombre}" del control de caducidades. Quedará guardado en la Papelera por si necesitas recuperarlo.`}
          onCancel={() => setCaducidadAEliminar(null)}
          onConfirm={() => {
            setArticulosCaducidad((prev) => prev.filter((x) => x.id !== caducidadAEliminar.id));
            setCaducidadAEliminar(null);
          }}
        />
      )}
    </div>
  );
}
