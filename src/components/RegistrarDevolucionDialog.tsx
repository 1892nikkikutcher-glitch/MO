"use client";

import { useState } from "react";
import { usePatientData } from "@/context/PatientDataContext";
import FirmaCanvas from "@/components/FirmaCanvas";
import { calcularCuenta, resolverDevoluciones } from "@/lib/cuentaPaciente";
import {
  calcularDisponibleDevolucion,
  construirDevolucion,
  devolucionValida,
  resumenDesdeDevoluciones,
  type DevolucionInput,
  type ItemDevolucionInput,
} from "@/lib/devolucionesPago";
import { montoMayorQue, redondearDinero } from "@/lib/dinero";
import { subirFirmaRecepcionDevolucion, dataUrlABlob } from "@/lib/firmaRecepcionDevolucion";
import { generarComprobanteDevolucionPdf } from "@/lib/generarComprobanteDevolucionPdf";
import { abrirVentanaPreviaWhatsapp, enviarPdfPorWhatsapp } from "@/lib/enviarPdfWhatsapp";
import AbrirWhatsAppPrompt from "@/components/AbrirWhatsAppPrompt";
import { manejarCambioNombre, slugify } from "@/lib/textoNombre";
import { useEnLinea } from "@/lib/useEnLinea";
import { enLineaAhora } from "@/lib/useEstadoConexion";
import { clasificarErrorDeCola, devolucionesPendientesComoCompletadas } from "@/lib/colaSinConexionPuro";
import { useColaDeEstaCuenta } from "@/lib/useColaSinConexion";
import {
  formatCurrency,
  motivoDevolucionOptions,
  motivoDevolucionLabel,
  efectoTratamientoOptions,
  efectoTratamientoLabel,
  metodoDevolucionOptions,
  metodoDevolucionLabel,
  relacionReceptorDevolucionLabel,
  type DevolucionPago,
  type EfectoTratamiento,
  type MetodoDevolucion,
  type MotivoDevolucion,
  type Pago,
  type RelacionReceptorDevolucion,
} from "@/lib/patientData";

const inputClass =
  "w-full rounded-lg border border-edge/10 bg-field px-3 py-2 text-sm text-ink outline-none focus:border-accent/60";

type PasoDevolucion = "seleccion-pago" | "detalle" | "metodo" | "confirmar" | "pendiente" | "firma" | "comprobante";

type ItemUI = { seleccionado: boolean; monto: string; efecto: EfectoTratamiento | "" };

function PillGroup<T extends string>({
  opciones,
  labels,
  valor,
  onChange,
}: {
  opciones: readonly T[];
  labels: Record<T, string>;
  valor: T | null;
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {opciones.map((opt) => (
        <button
          key={opt}
          type="button"
          onClick={() => onChange(opt)}
          className={`rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors ${
            valor === opt ? "border-danger/60 bg-danger/15 text-danger" : "border-edge/15 text-ink/60 hover:bg-surface"
          }`}
        >
          {labels[opt]}
        </button>
      ))}
    </div>
  );
}

export default function RegistrarDevolucionDialog({
  patientId,
  patientName,
  pagos,
  pagoPreseleccionado,
  onClose,
}: {
  patientId: string;
  patientName: string;
  pagos: Pago[];
  pagoPreseleccionado?: Pago;
  onClose: () => void;
}) {
  const {
    clinicUid,
    devolucionesPorPaciente,
    presupuestosPorPaciente,
    registrarDevolucion,
    encolarDevolucion,
    miUid,
    reconciliarSaldoPendiente,
    agregarFirmaRecepcionDevolucion,
    perfilDoctor,
    clinicInfo,
    userEmail,
  } = usePatientData();
  // Las devoluciones de este paciente que esperan conexión en ESTE dispositivo cuentan como ya devueltas para calcular lo
  // disponible: así no se puede devolver dos veces el mismo dinero mientras la primera no se confirma.
  const { tareas: tareasDeCola } = useColaDeEstaCuenta(clinicUid, miUid);
  const devolucionesDelServidor = devolucionesPorPaciente[patientId] ?? [];
  const devoluciones = [
    ...devolucionesDelServidor,
    ...devolucionesPendientesComoCompletadas(tareasDeCola, patientId).filter((p) => !devolucionesDelServidor.some((d) => d.id === p.id)),
  ];

  const [paso, setPaso] = useState<PasoDevolucion>(pagoPreseleccionado ? "detalle" : "seleccion-pago");
  const [pago, setPago] = useState<Pago | null>(pagoPreseleccionado ?? null);
  const [tipo, setTipo] = useState<"total" | "parcial">("parcial");
  const [desglosar, setDesglosar] = useState(false);
  const [items, setItems] = useState<Record<string, ItemUI>>({});
  const [montoLibre, setMontoLibre] = useState("");
  const [montoNoAsignado, setMontoNoAsignado] = useState("0");
  const [efectoGeneral, setEfectoGeneral] = useState<EfectoTratamiento | "">("");
  const [metodo, setMetodo] = useState<MetodoDevolucion | null>(null);
  const [motivo, setMotivo] = useState<MotivoDevolucion | null>(null);
  const [detalleMotivo, setDetalleMotivo] = useState("");
  const [recibeNombre, setRecibeNombre] = useState("");
  const [recibeRelacion, setRecibeRelacion] = useState<RelacionReceptorDevolucion | "">("");
  const [referenciaTransferencia, setReferenciaTransferencia] = useState("");
  const [devolucionId] = useState(() => `dev${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
  const [guardando, setGuardando] = useState(false);
  const enLinea = useEnLinea();
  const [errorGuardar, setErrorGuardar] = useState("");
  const [devolucionCompletada, setDevolucionCompletada] = useState<DevolucionPago | null>(null);
  const [saldoSincronizado, setSaldoSincronizado] = useState(true);
  const [sincronizando, setSincronizando] = useState(false);
  const [generandoPdf, setGenerandoPdf] = useState(false);
  const [errorPdf, setErrorPdf] = useState("");
  const [waUrlPendiente, setWaUrlPendiente] = useState<string | null>(null);

  const resumen = pago ? resumenDesdeDevoluciones(pago.id, devoluciones) : null;
  const disponible = pago ? calcularDisponibleDevolucion(pago, resumen) : null;

  // A qué concepto se aplica la devolución. Una devolución sin concepto no mueve ningún saldo, así que nunca se guarda así
  // cuando el pago tiene tratamientos: si el dinero que queda está en un solo concepto, se aplica a ese; si el pago se
  // repartió entre varios, quien registra elige de cuál (y cuánto) se devuelve.
  const restanteDeLinea = (l: Pago["lineas"][number]) => Math.max(0, redondearDinero(l.monto - (resumen?.devueltoPorLinea[l.id] ?? 0)));
  const lineasConSaldo = pago ? pago.lineas.filter((l) => restanteDeLinea(l) > 0) : [];
  const hayTratamientos = lineasConSaldo.some((l) => l.tratamientoId);
  const obligaDesglose = lineasConSaldo.length >= 2 && hayTratamientos;
  const lineaUnica = !obligaDesglose && lineasConSaldo.length === 1 && lineasConSaldo[0].tratamientoId ? lineasConSaldo[0] : null;
  const desglosarEf = desglosar || obligaDesglose;

  const itemsAfectados: ItemDevolucionInput[] = pago
    ? pago.lineas
        .filter((l) => items[l.id]?.seleccionado)
        .map((l) => ({
          lineaPagoId: l.id,
          tratamientoId: l.tratamientoId,
          folio: l.folio,
          label: l.label,
          montoDevuelto: Number(items[l.id]?.monto) || 0,
          efectoTratamiento: (items[l.id]?.efecto || null) as EfectoTratamiento | null,
        }))
    : [];

  const montoTotal = desglosarEf
    ? Math.round((itemsAfectados.reduce((s, i) => s + i.montoDevuelto, 0) + (Number(montoNoAsignado) || 0)) * 100) / 100
    : Number(montoLibre) || 0;

  const input: DevolucionInput | null = pago
    ? {
        patientId,
        pagoOrigenId: pago.id,
        tipo,
        monto: montoTotal,
        metodo,
        motivo,
        detalleMotivo: detalleMotivo.trim() || undefined,
        efectoTratamiento: desglosarEf
          ? montoNoAsignado && Number(montoNoAsignado) > 0
            ? efectoGeneral || null
            : null
          : lineaUnica
            ? null
            : efectoGeneral || null,
        itemsAfectados: desglosarEf
          ? itemsAfectados.length
            ? itemsAfectados
            : undefined
          : lineaUnica
            ? [
                {
                  lineaPagoId: lineaUnica.id,
                  tratamientoId: lineaUnica.tratamientoId,
                  folio: lineaUnica.folio,
                  label: lineaUnica.label,
                  montoDevuelto: montoTotal,
                  efectoTratamiento: (efectoGeneral || null) as EfectoTratamiento | null,
                },
              ]
            : undefined,
        montoNoAsignadoTratamientos: desglosarEf ? Number(montoNoAsignado) || 0 : lineaUnica ? 0 : montoTotal,
        recibidoPor: metodo === "efectivo" ? { nombre: recibeNombre, relacion: recibeRelacion || undefined } : undefined,
        referenciaTransferencia: referenciaTransferencia.trim() || undefined,
      }
    : null;

  const validacion = pago && input ? devolucionValida(input, pago, resumen) : null;

  // Vista previa de lo que la devolución le hace a la cuenta, con el mismo cálculo que usan Pagos, el selector y el reporte.
  const efectoEnCuenta = (() => {
    if (paso !== "confirmar" || !pago || !input || !validacion?.valido || !metodo || !motivo) return null;
    const presupuestos = presupuestosPorPaciente[patientId] ?? [];
    const simulada = construirDevolucion(input, "vista-previa", new Date().toISOString(), "");
    const antes = calcularCuenta(presupuestos, pagos, devoluciones).resumen;
    const despues = calcularCuenta(presupuestos, pagos, [...devoluciones, simulada]).resumen;
    const nombreDe = (tratamientoId: string | null) => {
      const l = pago.lineas.find((x) => x.tratamientoId === tratamientoId);
      return l ? `${l.folio ? `Folio ${l.folio} · ` : ""}${l.label}` : "Saldo a favor del paciente";
    };
    const aplicaciones = resolverDevoluciones([pago], [simulada]).flatMap((r) => r.aplicaciones);
    const lineas = aplicaciones.map((a) => {
      const que =
        a.clase === "reabre_saldo"
          ? "el cargo sigue vigente: el pago baja y el saldo por cobrar sube"
          : a.clase === "ajuste_cargo"
            ? "ajuste al cargo (queda registrado aparte): el cargo baja, el saldo por cobrar no sube"
            : "baja el saldo a favor";
      return `${nombreDe(a.tratamientoId)}: −${formatCurrency(a.monto)} · ${que}`;
    });
    return { lineas, antes, despues };
  })();
  // Lo que exige el registro final se pide en el paso donde se captura, no hasta el resumen.
  const faltaEnMetodo: string[] = [];
  if (!metodo) faltaEnMetodo.push("el método");
  if (metodo === "efectivo" && !recibeNombre.trim()) faltaEnMetodo.push("quién recibe el efectivo");
  if (!motivo) faltaEnMetodo.push("el motivo");
  if (motivo === "otro" && !detalleMotivo.trim()) faltaEnMetodo.push("describir el motivo");

  // El máximo se valida ya en el paso del monto (no hasta el resumen final): contra lo que de verdad queda del pago
  // original (monto − devoluciones previas) y, al desglosar, contra lo que queda de cada renglón.
  const excedeDisponible = disponible ? montoMayorQue(montoTotal, disponible.disponible) : false;
  const renglonesQueExceden = pago
    ? pago.lineas.filter((l) => {
        const sel = items[l.id];
        if (!desglosarEf || !sel?.seleccionado) return false;
        const devueltoPrevio = resumen?.devueltoPorLinea[l.id] ?? 0;
        const restante = Math.max(0, redondearDinero(l.monto - devueltoPrevio));
        return montoMayorQue(Number(sel.monto) || 0, restante);
      })
    : [];
  const montoNegativo = (desglosarEf ? itemsAfectados.some((i) => i.montoDevuelto < 0) || Number(montoNoAsignado) < 0 : Number(montoLibre) < 0);
  const montoNoPermitido = excedeDisponible || renglonesQueExceden.length > 0 || montoNegativo;
  // Lo que exige este primer paso: a qué concepto se aplica y qué ocurre con el tratamiento.
  const faltaEnDetalle: string[] = [];
  if (desglosarEf) {
    if (itemsAfectados.length === 0 && !(Number(montoNoAsignado) > 0)) faltaEnDetalle.push("elegir de qué concepto se devuelve");
    if (itemsAfectados.some((i) => !i.efectoTratamiento)) faltaEnDetalle.push("qué ocurre con cada tratamiento");
    if (Number(montoNoAsignado) > 0 && !efectoGeneral) faltaEnDetalle.push("qué ocurre con la parte sin tratamiento");
  } else if (!efectoGeneral) {
    faltaEnDetalle.push("qué ocurre con el tratamiento relacionado");
  }

  const seleccionarPago = (p: Pago) => {
    setPago(p);
    setPaso("detalle");
  };

  const toggleItem = (lineaId: string, montoMax: number) => {
    setItems((prev) => {
      const actual = prev[lineaId];
      if (actual?.seleccionado) return { ...prev, [lineaId]: { ...actual, seleccionado: false } };
      return { ...prev, [lineaId]: { seleccionado: true, monto: actual?.monto ?? String(montoMax), efecto: actual?.efecto ?? "" } };
    });
  };

  const activarTotal = () => {
    setTipo("total");
    if (!pago || !disponible) return;
    if (desglosarEf) {
      const nuevos: Record<string, ItemUI> = {};
      pago.lineas.forEach((l) => {
        const devueltoPrevio = resumen?.devueltoPorLinea[l.id] ?? 0;
        const restante = Math.max(0, Math.round((l.monto - devueltoPrevio) * 100) / 100);
        if (restante > 0) nuevos[l.id] = { seleccionado: true, monto: String(restante), efecto: items[l.id]?.efecto ?? "" };
      });
      setItems(nuevos);
      setMontoNoAsignado("0");
    } else {
      setMontoLibre(String(disponible.disponible));
    }
  };

  /** Sin conexión (o si la señal se cae justo al confirmar): la devolución se guarda en este dispositivo como PENDIENTE.
   * No mueve saldo ni corte de caja hasta que el servidor la confirme — por eso no hay firma ni comprobante todavía. */
  const guardarComoPendiente = async () => {
    if (!input) return;
    await encolarDevolucion(devolucionId, input, patientName);
    setPaso("pendiente");
  };

  const handleConfirmar = async () => {
    if (!pago || !input || !validacion?.valido || guardando) return;
    setGuardando(true);
    setErrorGuardar("");
    try {
      if (!enLineaAhora()) {
        await guardarComoPendiente();
        return;
      }
      const { devolucion, saldoSincronizado: sinc } = await registrarDevolucion(devolucionId, input, patientName);
      setDevolucionCompletada(devolucion);
      setSaldoSincronizado(sinc);
      setPaso(metodo === "efectivo" ? "firma" : "comprobante");
    } catch (err) {
      if (clasificarErrorDeCola(err) === "red") {
        // La respuesta pudo perderse con la transacción ya hecha: no importa, la cola reintenta con este mismo id y el
        // servidor reconoce que ya existe (ver completarDevolucion).
        try {
          await guardarComoPendiente();
          return;
        } catch {
          // Si ni siquiera se pudo guardar aquí, se muestra el error de siempre.
        }
      }
      setErrorGuardar(err instanceof Error ? err.message : "No se pudo completar la devolución. Verifica tu conexión e intenta de nuevo.");
    } finally {
      setGuardando(false);
    }
  };

  const reintentarSincronizacion = () => {
    setSincronizando(true);
    try {
      reconciliarSaldoPendiente(patientId);
      setSaldoSincronizado(true);
    } finally {
      setSincronizando(false);
    }
  };

  const enviarComprobante = async (accion: "imprimir" | "whatsapp") => {
    if (!devolucionCompletada || !pago) return;
    setGenerandoPdf(true);
    setErrorPdf("");
    const ventanaWhatsApp = accion === "whatsapp" ? abrirVentanaPreviaWhatsapp() : null;
    try {
      const blob = await generarComprobanteDevolucionPdf({
        devolucion: devolucionCompletada,
        pagoOrigen: pago,
        pacienteNombre: patientName,
        clinicaNombre: clinicInfo?.nombre || "",
        // "Quién registró la devolución" es el colaborador en sesión, no un
        // médico: se usa su correo de acceso (antes iba vacío y el
        // comprobante imprimía "—").
        registradoPorNombre: userEmail || "",
      });
      if (accion === "imprimir") {
        const url = URL.createObjectURL(blob);
        const w = window.open(url, "_blank");
        w?.addEventListener("load", () => w.print());
      } else {
        const nombreArchivo = `Devolucion_${slugify(patientName)}.pdf`;
        const caption = `Comprobante de devolución — ${patientName} · ${formatCurrency(devolucionCompletada.monto)}`;
        const resultado = await enviarPdfPorWhatsapp({ blob, nombreArchivo, caption, ventanaPrevia: ventanaWhatsApp });
        if (resultado.requiereAbrirManualmente) setWaUrlPendiente(resultado.waUrl);
      }
    } catch (err) {
      ventanaWhatsApp?.close();
      setErrorPdf(err instanceof Error ? err.message : "No se pudo generar el comprobante.");
    } finally {
      setGenerandoPdf(false);
    }
  };

  const [subiendoFirma, setSubiendoFirma] = useState(false);
  const [errorFirma, setErrorFirma] = useState("");

  const manejarFirma = async (dataUrl: string) => {
    if (!devolucionCompletada || !clinicUid) return;
    setSubiendoFirma(true);
    setErrorFirma("");
    try {
      const blob = await dataUrlABlob(dataUrl);
      const { path, url } = await subirFirmaRecepcionDevolucion(clinicUid, patientId, devolucionId, blob);
      await agregarFirmaRecepcionDevolucion(patientId, devolucionId, devolucionCompletada.pagoOrigenId, path, url);
      setDevolucionCompletada((prev) => (prev ? { ...prev, firmaRecepcionStoragePath: path, firmaRecepcionUrl: url } : prev));
      setPaso("comprobante");
    } catch (err) {
      // Nunca sugiere repetir la devolución — el dinero YA quedó registrado.
      setErrorFirma(err instanceof Error ? err.message : "No se pudo guardar la firma. Puedes continuar sin ella.");
    } finally {
      setSubiendoFirma(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 print:hidden">
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-danger/20 bg-modal p-6">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-ink">↩ Registrar devolución</h2>
          <button onClick={onClose} className="flex h-7 w-7 items-center justify-center rounded-full text-ink/50 hover:bg-surface hover:text-ink">
            ✕
          </button>
        </div>

        {paso === "seleccion-pago" && (
          <div className="space-y-2">
            <p className="text-xs text-ink/40">Selecciona el pago del que se va a devolver dinero.</p>
            {pagos.map((p) => {
              const res = resumenDesdeDevoluciones(p.id, devoluciones);
              const disp = calcularDisponibleDevolucion(p, res);
              if (disp.disponible <= 0) return null;
              return (
                <button
                  key={p.id}
                  onClick={() => seleccionarPago(p)}
                  className="w-full rounded-lg border border-edge/10 bg-inset p-3 text-left text-sm transition-colors hover:border-danger/40"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-ink">{p.fecha} — {p.lineas.map((l) => l.label).join(", ") || "Pago"}</span>
                    <span className="font-semibold text-ink">{formatCurrency(p.total)}</span>
                  </div>
                  <div className="mt-1 grid grid-cols-4 gap-2 text-[11px] text-ink/50">
                    <span>Original: {formatCurrency(disp.montoOriginal)}</span>
                    <span>Devuelto: {formatCurrency(disp.totalDevuelto)}</span>
                    <span>Neto: {formatCurrency(disp.neto)}</span>
                    <span className="font-semibold text-danger">Disponible: {formatCurrency(disp.disponible)}</span>
                  </div>
                </button>
              );
            })}
            {pagos.every((p) => calcularDisponibleDevolucion(p, resumenDesdeDevoluciones(p.id, devoluciones)).disponible <= 0) && (
              <p className="rounded-lg border border-dashed border-edge/15 p-4 text-center text-xs text-ink/30">
                Este paciente no tiene pagos con saldo disponible para devolver.
              </p>
            )}
          </div>
        )}

        {paso === "detalle" && pago && disponible && (
          <div className="space-y-4">
            <div className="rounded-lg border border-edge/10 bg-inset p-3 text-xs">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <span>Original: <span className="font-semibold text-ink">{formatCurrency(disponible.montoOriginal)}</span></span>
                <span>Devuelto: <span className="font-semibold text-ink">{formatCurrency(disponible.totalDevuelto)}</span></span>
                <span>Neto: <span className="font-semibold text-ink">{formatCurrency(disponible.neto)}</span></span>
                <span>Disponible: <span className="font-semibold text-danger">{formatCurrency(disponible.disponible)}</span></span>
              </div>
              {disponible.sobreDevuelto && (
                <p className="mt-2 text-danger">⚠️ Este pago muestra más devuelto que su monto original — revisa el historial antes de continuar.</p>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-ink/60">Tipo de devolución</label>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={activarTotal}
                  className={`flex-1 rounded-lg border py-2 text-xs font-semibold ${tipo === "total" ? "border-danger/60 bg-danger/15 text-danger" : "border-edge/15 text-ink/60"}`}
                >
                  Total
                </button>
                <button
                  type="button"
                  onClick={() => setTipo("parcial")}
                  className={`flex-1 rounded-lg border py-2 text-xs font-semibold ${tipo === "parcial" ? "border-danger/60 bg-danger/15 text-danger" : "border-edge/15 text-ink/60"}`}
                >
                  Parcial
                </button>
              </div>
            </div>

            {obligaDesglose ? (
              <p className="rounded-lg border border-warning/30 bg-warning/10 p-2.5 text-xs text-warning">
                Este pago se repartió entre varios conceptos. Elige de cuál se devuelve y cuánto: sin eso no se sabría a qué folio
                corresponde el dinero.
              </p>
            ) : (
              hayTratamientos && (
                <label className="flex items-center gap-2 text-xs font-medium text-ink/70">
                  <input type="checkbox" checked={desglosar} onChange={(e) => setDesglosar(e.target.checked)} className="h-4 w-4 accent-danger" />
                  Desglosar por renglón / tratamiento
                </label>
              )
            )}
            {lineaUnica && !desglosarEf && (
              <p className="text-xs text-ink/60">
                Se aplica a: <span className="font-semibold text-ink">{lineaUnica.folio ? `Folio ${lineaUnica.folio} · ` : ""}{lineaUnica.label}</span>
              </p>
            )}

            {!desglosarEf && (
              <div>
                <label className="mb-1 block text-xs font-medium text-ink/60">Monto a devolver</label>
                <input
                  type="number"
                  min={0}
                  max={disponible.disponible}
                  step="0.01"
                  value={montoLibre}
                  onChange={(e) => setMontoLibre(e.target.value)}
                  disabled={tipo === "total"}
                  aria-invalid={excedeDisponible}
                  aria-describedby="devolucion-maximo"
                  className={`${inputClass} ${tipo === "total" ? "cursor-not-allowed opacity-60" : ""} ${excedeDisponible ? "border-danger/60" : ""}`}
                />
                <p id="devolucion-maximo" className={`mt-1 text-xs ${excedeDisponible ? "font-semibold text-danger" : "text-ink/50"}`}>
                  {excedeDisponible
                    ? `El monto excede lo disponible. Máximo a devolver de este pago: ${formatCurrency(disponible.disponible)}.`
                    : `Máximo a devolver de este pago: ${formatCurrency(disponible.disponible)}${
                        disponible.totalDevuelto > 0 ? ` (ya se devolvieron ${formatCurrency(disponible.totalDevuelto)})` : ""
                      }.`}
                </p>
                <label className="mb-1 mt-3 block text-xs font-medium text-ink/60">¿Qué ocurre con el tratamiento relacionado?</label>
                <select value={efectoGeneral} onChange={(e) => setEfectoGeneral(e.target.value as EfectoTratamiento)} className={inputClass}>
                  <option value="">Selecciona...</option>
                  {efectoTratamientoOptions.map((e) => (
                    <option key={e} value={e}>{efectoTratamientoLabel[e]}</option>
                  ))}
                </select>
              </div>
            )}

            {desglosarEf && (
              <div className="space-y-2">
                {pago.lineas.map((l) => {
                  const devueltoPrevio = resumen?.devueltoPorLinea[l.id] ?? 0;
                  const restante = Math.max(0, Math.round((l.monto - devueltoPrevio) * 100) / 100);
                  if (restante <= 0) return null;
                  const it = items[l.id];
                  return (
                    <div key={l.id} className="rounded-lg border border-edge/10 bg-inset p-2.5 text-xs">
                      <label className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-2">
                          <input type="checkbox" checked={!!it?.seleccionado} onChange={() => toggleItem(l.id, restante)} className="h-4 w-4 accent-danger" />
                          <span className="text-ink">{l.label}</span>
                        </span>
                        <span className="text-ink/40">Disponible: {formatCurrency(restante)}</span>
                      </label>
                      {it?.seleccionado && (
                        <div className="mt-2 space-y-1.5 pl-6">
                          <input
                            type="number"
                            min={0}
                            max={restante}
                            value={it.monto}
                            onChange={(e) => setItems((prev) => ({ ...prev, [l.id]: { ...prev[l.id], monto: e.target.value } }))}
                            className={inputClass}
                          />
                          <select
                            value={it.efecto}
                            onChange={(e) => setItems((prev) => ({ ...prev, [l.id]: { ...prev[l.id], efecto: e.target.value as EfectoTratamiento } }))}
                            className={inputClass}
                          >
                            <option value="">¿Qué ocurre con este tratamiento?</option>
                            {efectoTratamientoOptions.map((e) => (
                              <option key={e} value={e}>{efectoTratamientoLabel[e]}</option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>
                  );
                })}
                <div>
                  <label className="mb-1 block text-xs font-medium text-ink/60">Monto adicional sin tratamiento asociado (opcional)</label>
                  <input type="number" min={0} value={montoNoAsignado} onChange={(e) => setMontoNoAsignado(e.target.value)} className={inputClass} />
                  {Number(montoNoAsignado) > 0 && (
                    <select value={efectoGeneral} onChange={(e) => setEfectoGeneral(e.target.value as EfectoTratamiento)} className={`${inputClass} mt-1.5`}>
                      <option value="">¿Qué ocurre con esta parte?</option>
                      {efectoTratamientoOptions.map((e) => (
                        <option key={e} value={e}>{efectoTratamientoLabel[e]}</option>
                      ))}
                    </select>
                  )}
                </div>
                <div className="rounded-lg border border-edge/10 bg-inset px-3 py-2 text-sm">
                  <span className="text-ink/50">Total a devolver: </span>
                  <span className="font-semibold text-ink">{formatCurrency(montoTotal)}</span>
                  <p className={`mt-1 text-xs ${montoNoPermitido ? "font-semibold text-danger" : "text-ink/50"}`}>
                    {renglonesQueExceden.length > 0
                      ? `Excede lo disponible en: ${renglonesQueExceden.map((l) => l.label).join(", ")}.`
                      : excedeDisponible
                        ? `El total excede lo disponible. Máximo a devolver de este pago: ${formatCurrency(disponible.disponible)}.`
                        : `Máximo a devolver de este pago: ${formatCurrency(disponible.disponible)}.`}
                  </p>
                </div>
              </div>
            )}

            {faltaEnDetalle.length > 0 && montoTotal > 0 && (
              <p role="status" className="text-[11px] text-warning">
                Para continuar falta: {faltaEnDetalle.join(", ")}.
              </p>
            )}

            <div className="flex gap-3">
              <button onClick={onClose} className="flex-1 rounded-lg border border-edge/15 py-2.5 text-sm font-semibold text-ink/80 hover:bg-surface">
                Cancelar
              </button>
              <button
                onClick={() => setPaso("metodo")}
                disabled={montoTotal <= 0 || montoNoPermitido || faltaEnDetalle.length > 0}
                className="flex-1 rounded-lg border border-danger/50 bg-danger/15 py-2.5 text-sm font-semibold text-danger transition-opacity hover:bg-danger/25 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Siguiente
              </button>
            </div>
          </div>
        )}

        {paso === "metodo" && (
          <div className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-ink/60">Método</label>
              <PillGroup opciones={metodoDevolucionOptions} labels={metodoDevolucionLabel} valor={metodo} onChange={setMetodo} />
            </div>

            {metodo === "efectivo" && (
              <div className="space-y-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-ink/60">¿Quién recibe el efectivo?</label>
                  <input
                    type="text"
                    value={recibeNombre}
                    onChange={(e) => manejarCambioNombre(e, setRecibeNombre)}
                    placeholder="Nombre de quien recibe"
                    aria-invalid={!recibeNombre.trim()}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-ink/60">Relación con el paciente</label>
                  <select value={recibeRelacion} onChange={(e) => setRecibeRelacion(e.target.value as RelacionReceptorDevolucion)} className={inputClass}>
                    <option value="">Selecciona...</option>
                    {(Object.keys(relacionReceptorDevolucionLabel) as RelacionReceptorDevolucion[]).map((r) => (
                      <option key={r} value={r}>{relacionReceptorDevolucionLabel[r]}</option>
                    ))}
                  </select>
                </div>
              </div>
            )}
            {metodo === "transferencia" && (
              <div>
                <label className="mb-1 block text-xs font-medium text-ink/60">Referencia bancaria / comprobante (opcional)</label>
                <input type="text" value={referenciaTransferencia} onChange={(e) => setReferenciaTransferencia(e.target.value)} className={inputClass} />
              </div>
            )}
            {metodo === "reverso_tarjeta" && (
              <p className="rounded-lg border border-warning/30 bg-warning/10 p-3 text-xs text-warning">
                Esto solo registra que se inició el reverso — MO no confirma automáticamente que el banco/procesador ya devolvió el dinero.
              </p>
            )}

            <div>
              <label className="mb-1 block text-xs font-medium text-ink/60">Motivo</label>
              <select value={motivo ?? ""} onChange={(e) => setMotivo(e.target.value as MotivoDevolucion)} className={inputClass}>
                <option value="">Selecciona...</option>
                {motivoDevolucionOptions.map((m) => (
                  <option key={m} value={m}>{motivoDevolucionLabel[m]}</option>
                ))}
              </select>
              {motivo === "otro" && (
                <input
                  type="text"
                  value={detalleMotivo}
                  onChange={(e) => setDetalleMotivo(e.target.value)}
                  placeholder="Describe el motivo"
                  className={`${inputClass} mt-2`}
                />
              )}
            </div>

            {faltaEnMetodo.length > 0 && (metodo || motivo) && (
              <p role="status" className="text-[11px] text-warning">
                Para continuar falta: {faltaEnMetodo.join(", ")}.
              </p>
            )}

            <div className="flex gap-3">
              <button onClick={() => setPaso("detalle")} className="flex-1 rounded-lg border border-edge/15 py-2.5 text-sm font-semibold text-ink/80 hover:bg-surface">
                Atrás
              </button>
              <button
                onClick={() => setPaso("confirmar")}
                disabled={faltaEnMetodo.length > 0}
                className="flex-1 rounded-lg border border-danger/50 bg-danger/15 py-2.5 text-sm font-semibold text-danger transition-opacity hover:bg-danger/25 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Siguiente
              </button>
            </div>
          </div>
        )}

        {paso === "confirmar" && pago && (
          <div className="space-y-4">
            <div className="rounded-lg border border-edge/10 bg-inset p-3 text-sm">
              <div className="flex justify-between"><span className="text-ink/50">Monto a devolver</span><span className="font-semibold text-danger">{formatCurrency(montoTotal)}</span></div>
              <div className="flex justify-between"><span className="text-ink/50">Tipo</span><span className="text-ink">{tipo === "total" ? "Total" : "Parcial"}</span></div>
              <div className="flex justify-between"><span className="text-ink/50">Método</span><span className="text-ink">{metodo ? metodoDevolucionLabel[metodo] : "—"}</span></div>
              <div className="flex justify-between"><span className="text-ink/50">Motivo</span><span className="text-ink">{motivo ? motivoDevolucionLabel[motivo] : "—"}</span></div>
              {metodo === "efectivo" && <div className="flex justify-between"><span className="text-ink/50">Recibe</span><span className="text-ink">{recibeNombre}</span></div>}
            </div>

            {efectoEnCuenta && (
              <div className="rounded-lg border border-edge/10 bg-inset p-3 text-xs" aria-label="Efecto en la cuenta del paciente">
                <p className="mb-1 font-semibold text-ink/70">Qué cambia en la cuenta</p>
                <ul className="space-y-0.5 text-ink/70">
                  {efectoEnCuenta.lineas.map((t, i) => (
                    <li key={i}>· {t}</li>
                  ))}
                </ul>
                <div className="mt-2 space-y-0.5 border-t border-edge/10 pt-2">
                  <div className="flex justify-between"><span className="text-ink/50">Pagado a cargos</span><span className="text-ink">{formatCurrency(efectoEnCuenta.antes.pagadoACargos)} → {formatCurrency(efectoEnCuenta.despues.pagadoACargos)}</span></div>
                  <div className="flex justify-between"><span className="text-ink/50">Saldo por cobrar</span><span className="font-semibold text-ink">{formatCurrency(efectoEnCuenta.antes.porCobrar)} → {formatCurrency(efectoEnCuenta.despues.porCobrar)}</span></div>
                </div>
              </div>
            )}

            {validacion && !validacion.valido && <p className="text-xs text-danger">{validacion.motivo}</p>}
            {errorGuardar && <p className="text-xs text-danger">{errorGuardar}</p>}

            <div className="flex gap-3">
              <button onClick={() => setPaso("metodo")} disabled={guardando} className="flex-1 rounded-lg border border-edge/15 py-2.5 text-sm font-semibold text-ink/80 hover:bg-surface disabled:opacity-40">
                Atrás
              </button>
              <button
                onClick={handleConfirmar}
                disabled={!validacion?.valido || guardando}
                className="flex-1 rounded-lg border border-danger/60 bg-danger/20 py-2.5 text-sm font-semibold text-danger transition-opacity hover:bg-danger/30 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {guardando ? "Guardando…" : enLinea ? "Completar devolución" : "Guardar como pendiente"}
              </button>
            </div>
            {!enLinea && (
              <p role="status" data-aviso="devolucion-sin-conexion" className="mt-2 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-ink/80">
                Sin conexión: la devolución se guarda como <strong>pendiente</strong> en este dispositivo y se confirma en el
                servidor cuando regrese la señal. Mientras tanto no mueve el saldo del paciente ni el corte de caja.{" "}
                <strong>No entregues el dinero hasta que aparezca confirmada.</strong>
              </p>
            )}
          </div>
        )}

        {paso === "pendiente" && (
          <div className="space-y-4" data-paso="devolucion-pendiente">
            <div className="flex items-center gap-2 text-warning">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-warning/15 text-lg">⏳</span>
              <span className="text-sm font-semibold">Devolución guardada como pendiente</span>
            </div>
            <div className="rounded-lg border border-edge/10 bg-inset px-3 py-2 text-sm">
              <div className="flex justify-between"><span className="text-ink/50">Monto</span><span className="font-semibold text-danger">{formatCurrency(montoTotal)}</span></div>
              <div className="flex justify-between"><span className="text-ink/50">Paciente</span><span className="text-ink">{patientName}</span></div>
              <div className="flex justify-between"><span className="text-ink/50">Método</span><span className="text-ink">{metodo ? metodoDevolucionLabel[metodo] : "—"}</span></div>
            </div>
            <p className="rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-ink/80">
              Todavía <strong>no está confirmada</strong>: no se ha movido el saldo del paciente ni el corte de caja.{" "}
              <strong>No entregues el dinero hasta que aparezca confirmada.</strong> En cuanto regrese la conexión MO la envía
              sola y te avisa arriba; si el servidor la rechaza (por ejemplo, porque ese pago ya se devolvió desde otro
              dispositivo), también te lo dirá ahí.
            </p>
            <button onClick={onClose} className="w-full rounded-lg border border-accent/60 bg-accent/15 py-2.5 text-sm font-semibold text-accent hover:bg-accent/25">
              Entendido
            </button>
          </div>
        )}

        {paso === "firma" && devolucionCompletada && (
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-success">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-success/15 text-lg">✓</span>
              <span className="text-sm font-semibold">Devolución completada</span>
            </div>
            <p className="text-xs text-ink/50">
              Firma opcional de acuse de recepción — solo confirma que el dinero fue recibido, no implica renuncia de derechos.
            </p>
            {errorFirma && <p className="text-xs text-danger">{errorFirma}</p>}
            <FirmaCanvas etiqueta="Firma de quien recibe" onCancel={() => setPaso("comprobante")} onSave={manejarFirma} />
            {subiendoFirma && <p className="text-xs text-ink/40">Guardando firma…</p>}
          </div>
        )}

        {paso === "comprobante" && devolucionCompletada && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-success">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-success/15 text-lg">✓</span>
              <span className="text-sm font-semibold">Devolución completada</span>
            </div>
            <div className="rounded-lg border border-edge/10 bg-inset px-3 py-2 text-sm">
              <div className="flex justify-between"><span className="text-ink/50">Devuelto</span><span className="font-semibold text-danger">{formatCurrency(devolucionCompletada.monto)}</span></div>
            </div>

            <div className="space-y-1 text-xs">
              <p>Devolución: <span className="font-semibold text-success">✓ Completada</span></p>
              <p>Firma de recepción: <span className="font-semibold text-ink/60">{devolucionCompletada.firmaRecepcionUrl ? "✓ Capturada" : "○ Pendiente"}</span></p>
            </div>

            {!saldoSincronizado && (
              <div className="rounded-lg border border-warning/30 bg-warning/10 p-3 text-xs text-warning">
                <p>La devolución quedó completada. El saldo pendiente del paciente todavía debe sincronizarse.</p>
                <button onClick={reintentarSincronizacion} disabled={sincronizando} className="mt-2 rounded-lg border border-warning/50 px-3 py-1.5 font-semibold hover:bg-warning/10 disabled:opacity-40">
                  {sincronizando ? "Sincronizando…" : "Reintentar sincronización"}
                </button>
              </div>
            )}

            {errorPdf && <p className="text-xs text-danger">{errorPdf}. <button onClick={() => enviarComprobante("imprimir")} className="underline">Generar de nuevo</button></p>}

            <div className="flex flex-wrap gap-2">
              <button onClick={() => enviarComprobante("imprimir")} disabled={generandoPdf} className="flex-1 rounded-lg border border-edge/15 py-2 text-sm font-semibold text-ink/80 hover:bg-surface disabled:opacity-40">
                {generandoPdf ? "Generando…" : "Imprimir comprobante"}
              </button>
              <button onClick={() => enviarComprobante("whatsapp")} disabled={generandoPdf} className="flex-1 rounded-lg border border-success/40 py-2 text-sm font-semibold text-success hover:bg-success/10 disabled:opacity-40">
                Enviar por WhatsApp
              </button>
            </div>

            <button onClick={onClose} className="w-full rounded-lg border border-accent/60 bg-accent/15 py-2.5 text-sm font-semibold text-accent hover:bg-accent/25">
              Listo
            </button>
          </div>
        )}
      </div>

      {waUrlPendiente && <AbrirWhatsAppPrompt waUrl={waUrlPendiente} onCerrar={() => setWaUrlPendiente(null)} />}
    </div>
  );
}
