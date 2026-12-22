"use client";

import { useRef, useState } from "react";
import ConfirmarEliminar from "@/components/ConfirmarEliminar";
import { usePatientData } from "@/context/PatientDataContext";
import type { FotoPaciente } from "@/lib/patientData";
import { actualizarTarea, obtenerTarea, quitarTarea } from "@/lib/colaSinConexion";
import type { CampoFotoCola, FotoVisible, TareaFoto } from "@/lib/colaSinConexionPuro";
import { idTareaDeFoto, subirOEncolarFoto } from "@/lib/fotosSinConexion";
import { useFotosConPendientes } from "@/lib/useFotosConPendientes";
import {
  conVista,
  esVistaIntraoral,
  fotosDeVista,
  fotosSinClasificar,
  VISTAS_INTRAORALES,
  vistasCompletadas,
  type VistaIntraoral,
} from "@/lib/fotosIntraorales";
import { archivarYQuitarFoto } from "@/lib/papeleraFirestore";
import type { CampoFoto } from "@/lib/papelera";
import { MENSAJE_ROL_SIN_PERMISO_ELIMINAR } from "@/lib/permisosRol";
import {
  conDetallesRadiografia,
  detallesParaGuardar,
  etiquetaRadiografia,
  NOTA_RADIOGRAFIA_MAX,
  TIPOS_RADIOGRAFIA,
} from "@/lib/radiografias";
import {
  conDetallesDocumento,
  detallesDocumentoParaGuardar,
  etiquetaDocumento,
  TIPOS_DOCUMENTO,
} from "@/lib/documentosPaciente";

function UploadIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
      <path
        d="M12 16V4M12 4 7 9M12 4l5 5M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function DownloadIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
      <path
        d="M12 4v12M12 16 7 11M12 16l5-5M4 20h16"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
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

/** Una foto que aún espera conexión en este dispositivo: se ve aquí, pero todavía no está en el expediente ni la ven los demás. */
const esPendiente = (foto: FotoPaciente | null | undefined) => !!(foto as FotoVisible | null | undefined)?.pendiente;

function InsigniaPendiente() {
  return (
    <span
      data-foto-pendiente
      className="pointer-events-none absolute left-1.5 top-1.5 z-10 rounded-full bg-warning px-2 py-0.5 text-[10px] font-semibold text-black shadow"
    >
      ⏳ Pendiente de subir
    </span>
  );
}

const MENSAJE_PENDIENTE_DESCARTAR = "Todavía no se sube: se descartará de este dispositivo y no quedará en el expediente.";

/** Tarjeta de una sola foto (Foto de Perfil, INE Frente, INE Reverso) —
 * comparten el mismo patrón: círculo/recuadro de vista previa + subir o
 * cambiar + descargar. */
function SingleUploadCard({
  label,
  ayuda,
  redonda,
  foto,
  onUpload,
  onRemove,
}: {
  label: string;
  ayuda: string;
  redonda?: boolean;
  foto: FotoPaciente | null | undefined;
  onUpload: (file: File) => Promise<void>;
  onRemove: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [subiendo, setSubiendo] = useState(false);
  const [error, setError] = useState("");
  const [confirmarEliminar, setConfirmarEliminar] = useState(false);

  const handleFile = async (file: File) => {
    setSubiendo(true);
    setError("");
    try {
      await onUpload(file);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo subir la imagen.");
    } finally {
      setSubiendo(false);
    }
  };

  return (
    <div className="flex-1 space-y-2">
      {label && <p className="text-xs font-medium text-ink/60">{label}</p>}
      <div className="flex items-center gap-4">
        <div
          className={`flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden border border-edge/10 bg-inset ${
            redonda ? "rounded-full" : "rounded-xl"
          }`}
        >
          {foto ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={foto.url} alt={label} className="h-full w-full object-cover" />
          ) : (
            <span className="px-2 text-center text-xs text-ink/30">Sin foto</span>
          )}
        </div>
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => inputRef.current?.click()}
              disabled={subiendo}
              className="flex items-center gap-2 rounded-lg border border-accent/40 px-3 py-1.5 text-xs font-semibold text-accent transition-colors hover:bg-accent/10 disabled:opacity-50"
            >
              <UploadIcon />
              {subiendo ? "Subiendo…" : foto ? "Cambiar" : "Subir foto"}
            </button>
            {foto && (
              <>
                <a
                  href={foto.url}
                  download={foto.name}
                  className="flex items-center gap-2 rounded-lg border border-edge/15 px-3 py-1.5 text-xs font-semibold text-ink/70 transition-colors hover:bg-surface"
                >
                  <DownloadIcon />
                  Descargar
                </a>
                <button
                  onClick={() => setConfirmarEliminar(true)}
                  className="flex items-center gap-2 rounded-lg border border-edge/15 px-3 py-1.5 text-xs font-semibold text-danger/80 transition-colors hover:bg-danger/10"
                >
                  <TrashIcon />
                  Quitar
                </button>
              </>
            )}
          </div>
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) handleFile(file);
            }}
          />
          <p className="text-xs text-ink/30">{ayuda}</p>
          {esPendiente(foto) && (
            <p data-foto-pendiente className="text-xs font-semibold text-warning">
              ⏳ Pendiente de subir: se envía sola cuando regrese la conexión.
            </p>
          )}
          {error && <p className="text-xs text-danger">{error}</p>}
        </div>
      </div>

      {confirmarEliminar && (
        <ConfirmarEliminar
          titulo={label ? `¿Quitar ${label.toLowerCase()}?` : "¿Quitar esta foto?"}
          mensaje={esPendiente(foto) ? MENSAJE_PENDIENTE_DESCARTAR : "Quedará guardado en la Papelera por si necesitas recuperarlo."}
          onCancel={() => setConfirmarEliminar(false)}
          onConfirm={() => {
            onRemove();
            setConfirmarEliminar(false);
          }}
        />
      )}
    </div>
  );
}

function GalleryUploadCard({
  title,
  fotos,
  onAdd,
  onRemove,
}: {
  title: string;
  fotos: FotoPaciente[];
  onAdd: (files: File[]) => Promise<void>;
  onRemove: (foto: FotoPaciente) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [fotoAEliminar, setFotoAEliminar] = useState<FotoPaciente | null>(null);
  const [subiendo, setSubiendo] = useState(false);
  const [error, setError] = useState("");

  return (
    <div className="space-y-4 rounded-2xl border border-edge/10 bg-surface p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-ink/60">{title}</h3>
        </div>
        <button
          onClick={() => inputRef.current?.click()}
          disabled={subiendo}
          className="flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border border-accent/40 px-3 py-1.5 text-xs font-semibold text-accent transition-colors hover:bg-accent/10 disabled:opacity-50"
        >
          <UploadIcon />
          {subiendo ? "Subiendo…" : "Subir fotografía"}
        </button>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          multiple
          className="sr-only"
          onChange={async (e) => {
            // input.files es la misma FileList en vivo, no una copia: si se
            // guarda la referencia y luego se limpia e.target.value (para
            // poder volver a elegir el mismo archivo después), esa misma
            // FileList queda vacía y "files" también — hay que copiarla a un
            // arreglo de File antes de limpiar el input.
            const files = e.target.files ? Array.from(e.target.files) : [];
            e.target.value = "";
            if (files.length === 0) return;
            setSubiendo(true);
            setError("");
            try {
              await onAdd(files);
            } catch (err) {
              setError(err instanceof Error ? err.message : "No se pudieron subir las fotos.");
            } finally {
              setSubiendo(false);
            }
          }}
        />
      </div>

      {error && <p className="text-xs text-danger">{error}</p>}

      {fotos.length === 0 ? (
        <div className="rounded-xl border border-dashed border-edge/15 p-8 text-center text-sm text-ink/30">
          Aún no hay fotografías cargadas
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
          {fotos.map((foto) => (
            <div
              key={foto.id}
              className="group relative aspect-square overflow-hidden rounded-xl border border-edge/10 bg-inset"
            >
              {esPendiente(foto) && <InsigniaPendiente />}
              {/* Un toque abre la imagen completa en otra pestaña (para ver el detalle de una radiografía). */}
              <a href={foto.url} target="_blank" rel="noreferrer" title="Abrir imagen completa" className="block h-full w-full">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={foto.url} alt={foto.name} className="h-full w-full object-cover" />
              </a>
              <div className="pointer-events-none absolute inset-0 flex items-end justify-end gap-1.5 bg-gradient-to-t from-black/70 via-transparent to-transparent p-2 opacity-0 transition-opacity group-hover:opacity-100">
                <a
                  href={foto.url}
                  download={foto.name}
                  title="Descargar"
                  className="pointer-events-auto flex h-7 w-7 items-center justify-center rounded-full border border-edge/20 bg-inset text-ink/80 transition-colors hover:border-accent/60 hover:text-accent"
                >
                  <DownloadIcon />
                </a>
                <button
                  onClick={() => setFotoAEliminar(foto)}
                  title="Eliminar"
                  className="pointer-events-auto flex h-7 w-7 items-center justify-center rounded-full border border-edge/20 bg-inset text-ink/80 transition-colors hover:border-danger/60 hover:text-danger"
                >
                  <TrashIcon />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {fotoAEliminar && (
        <ConfirmarEliminar
          titulo="¿Eliminar esta fotografía?"
          mensaje={esPendiente(fotoAEliminar) ? MENSAJE_PENDIENTE_DESCARTAR : "Quedará guardado en la Papelera por si necesitas recuperarlo."}
          onCancel={() => setFotoAEliminar(null)}
          onConfirm={() => {
            onRemove(fotoAEliminar);
            setFotoAEliminar(null);
          }}
        />
      )}
    </div>
  );
}

function EditIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
      <path d="M4 20h4L19 9l-4-4L4 16v4ZM13.5 6.5l4 4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

type TextosDetalles = {
  /** Etiqueta del selector de tipo ("Tipo de radiografía"). */
  etiquetaTipo: string;
  tipos: readonly string[];
  placeholderNota: string;
};

const TEXTOS_RADIOGRAFIA: TextosDetalles = {
  etiquetaTipo: "Tipo de radiografía",
  tipos: TIPOS_RADIOGRAFIA,
  placeholderNota: "Ej. Control de endodoncia del 46; se ve lesión periapical.",
};

const TEXTOS_DOCUMENTO: TextosDetalles = {
  etiquetaTipo: "Tipo de documento",
  tipos: TIPOS_DOCUMENTO,
  placeholderNota: "Ej. Biometría hemática del 20 de octubre, previa a la cirugía.",
};

/** Pide el tipo y la nota de una radiografía o un documento (al subirlo o al editarlo). */
function DetallesRadiografiaDialog({
  titulo,
  subtitulo,
  inicial,
  textoGuardar,
  textos = TEXTOS_RADIOGRAFIA,
  guardar = detallesParaGuardar,
  onGuardar,
  onCancelar,
}: {
  titulo: string;
  subtitulo?: string;
  inicial: { tipo?: string; nota?: string };
  textoGuardar: string;
  textos?: TextosDetalles;
  guardar?: (detalles: { tipo?: string; nota?: string }) => { tipo?: string; nota?: string };
  onGuardar: (detalles: { tipo?: string; nota?: string }) => void;
  onCancelar: () => void;
}) {
  const [tipo, setTipo] = useState(inicial.tipo ?? "");
  const [nota, setNota] = useState(inicial.nota ?? "");
  const campo =
    "w-full rounded-lg border border-edge/10 bg-field px-3 py-2 text-sm text-ink placeholder-ink/30 outline-none focus:border-accent/60";
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-sm rounded-2xl border border-edge/10 bg-modal p-6">
        <h3 className="text-base font-semibold text-ink">{titulo}</h3>
        {subtitulo && <p className="mt-1 text-xs text-ink/50">{subtitulo}</p>}
        <div className="mt-4 space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-ink/60">{textos.etiquetaTipo}</label>
            <select value={tipo} onChange={(e) => setTipo(e.target.value)} className={campo}>
              <option value="">Sin especificar</option>
              {textos.tipos.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-ink/60">Nota (opcional)</label>
            <textarea
              value={nota}
              onChange={(e) => setNota(e.target.value.slice(0, NOTA_RADIOGRAFIA_MAX))}
              rows={3}
              placeholder={textos.placeholderNota}
              className={campo}
            />
            <div className="mt-0.5 text-right text-[11px] text-ink/40">
              {nota.length}/{NOTA_RADIOGRAFIA_MAX}
            </div>
          </div>
        </div>
        <div className="mt-5 flex gap-3">
          <button
            onClick={onCancelar}
            className="flex-1 rounded-lg border border-edge/15 py-2 text-sm font-semibold text-ink/80 transition-colors hover:bg-surface"
          >
            Cancelar
          </button>
          <button
            onClick={() => onGuardar(guardar({ tipo, nota }))}
            className="flex-1 rounded-lg border border-accent/60 bg-accent/15 py-2 text-sm font-semibold text-accent transition-opacity hover:bg-accent/25"
          >
            {textoGuardar}
          </button>
        </div>
      </div>
    </div>
  );
}

type ConfigTarjetaConDetalles = {
  titulo: string;
  ayuda: string;
  botonSubir: string;
  vacio: string;
  errorSubida: string;
  dialogoSubir: string;
  dialogoEditar: string;
  eliminarTitulo: string;
  textos: TextosDetalles;
  etiqueta: (foto: FotoPaciente) => string;
  guardar: (detalles: { tipo?: string; nota?: string }) => { tipo?: string; nota?: string };
};

const CONFIG_RADIOGRAFIAS: ConfigTarjetaConDetalles = {
  titulo: "Radiografías",
  ayuda: "Toma una foto de la radiografía (o sube la imagen). Se guarda con más resolución para poder ver el detalle; ponle su tipo y una nota.",
  botonSubir: "Subir radiografía",
  vacio: "Aún no hay radiografías cargadas",
  errorSubida: "No se pudieron subir las radiografías.",
  dialogoSubir: "Datos de la radiografía",
  dialogoEditar: "Editar radiografía",
  eliminarTitulo: "¿Eliminar esta radiografía?",
  textos: TEXTOS_RADIOGRAFIA,
  etiqueta: etiquetaRadiografia,
  guardar: detallesParaGuardar,
};

const CONFIG_DOCUMENTOS: ConfigTarjetaConDetalles = {
  titulo: "Documentos",
  ayuda:
    "Toma una foto de un documento del paciente (estudios, recetas de otro médico, referencias) o del papel firmado por el paciente: elige su tipo «… firmado» (consentimiento, aviso de privacidad, acuerdo…) y el Flujo de formatos lo marca como realizado. Ponle su tipo y una nota; podrás compartirlo con un colega desde MO Conecta, en «Documentos del paciente».",
  botonSubir: "Subir documento",
  vacio: "Aún no hay documentos cargados",
  errorSubida: "No se pudieron subir los documentos.",
  dialogoSubir: "Datos del documento",
  dialogoEditar: "Editar documento",
  eliminarTitulo: "¿Eliminar este documento?",
  textos: TEXTOS_DOCUMENTO,
  etiqueta: etiquetaDocumento,
  guardar: detallesDocumentoParaGuardar,
};

/** Fotos con tipo y nota (radiografías y documentos): se suben con más resolución, la imagen se ve completa (sin
 * recortar) y cada una lleva su tipo y una nota que se pueden editar después. */
function FotosConDetallesCard({
  config,
  fotos,
  onAdd,
  onActualizar,
  onRemove,
}: {
  config: ConfigTarjetaConDetalles;
  fotos: FotoPaciente[];
  onAdd: (files: File[], detalles: { tipo?: string; nota?: string }) => Promise<void>;
  onActualizar: (foto: FotoPaciente, detalles: { tipo?: string; nota?: string }) => void;
  onRemove: (foto: FotoPaciente) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [pendientes, setPendientes] = useState<File[] | null>(null);
  const [editando, setEditando] = useState<FotoPaciente | null>(null);
  const [fotoAEliminar, setFotoAEliminar] = useState<FotoPaciente | null>(null);
  const [subiendo, setSubiendo] = useState(false);
  const [error, setError] = useState("");

  const subir = async (files: File[], detalles: { tipo?: string; nota?: string }) => {
    setPendientes(null);
    setSubiendo(true);
    setError("");
    try {
      await onAdd(files, detalles);
    } catch (err) {
      setError(err instanceof Error ? err.message : config.errorSubida);
    } finally {
      setSubiendo(false);
    }
  };

  const fechaCorta = (iso: string) => {
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("es-MX", { day: "2-digit", month: "short", year: "numeric" });
  };

  return (
    <div className="space-y-4 rounded-2xl border border-edge/10 bg-surface p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-ink/60">{config.titulo}</h3>
          <p className="mt-1 text-xs text-ink/40">{config.ayuda}</p>
        </div>
        <button
          onClick={() => inputRef.current?.click()}
          disabled={subiendo}
          className="flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border border-accent/40 px-3 py-1.5 text-xs font-semibold text-accent transition-colors hover:bg-accent/10 disabled:opacity-50"
        >
          <UploadIcon />
          {subiendo ? "Subiendo…" : config.botonSubir}
        </button>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          multiple
          className="sr-only"
          onChange={(e) => {
            // Copia a un arreglo antes de limpiar el input (la FileList es la misma en vivo).
            const files = e.target.files ? Array.from(e.target.files) : [];
            e.target.value = "";
            if (files.length > 0) setPendientes(files);
          }}
        />
      </div>

      {error && <p className="text-xs text-danger">{error}</p>}

      {fotos.length === 0 ? (
        <div className="rounded-xl border border-dashed border-edge/15 p-8 text-center text-sm text-ink/30">{config.vacio}</div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {fotos.map((foto) => (
            <div key={foto.id} className="overflow-hidden rounded-xl border border-edge/10 bg-inset">
              <div className="group relative aspect-[16/9]">
                {esPendiente(foto) && <InsigniaPendiente />}
                {/* Un toque abre la imagen completa en otra pestaña (para ver el detalle). */}
                <a href={foto.url} target="_blank" rel="noreferrer" title="Abrir imagen completa" className="block h-full w-full">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={foto.url} alt={foto.name} className="h-full w-full bg-black object-contain" />
                </a>
                <div className="pointer-events-none absolute inset-0 flex items-end justify-end gap-1.5 bg-gradient-to-t from-black/70 via-transparent to-transparent p-2 opacity-0 transition-opacity group-hover:opacity-100">
                  <button
                    onClick={() => setEditando(foto)}
                    title="Editar tipo y nota"
                    className="pointer-events-auto flex h-7 w-7 items-center justify-center rounded-full border border-edge/20 bg-inset text-ink/80 transition-colors hover:border-accent/60 hover:text-accent"
                  >
                    <EditIcon />
                  </button>
                  <a
                    href={foto.url}
                    download={foto.name}
                    title="Descargar"
                    className="pointer-events-auto flex h-7 w-7 items-center justify-center rounded-full border border-edge/20 bg-inset text-ink/80 transition-colors hover:border-accent/60 hover:text-accent"
                  >
                    <DownloadIcon />
                  </a>
                  <button
                    onClick={() => setFotoAEliminar(foto)}
                    title="Eliminar"
                    className="pointer-events-auto flex h-7 w-7 items-center justify-center rounded-full border border-edge/20 bg-inset text-ink/80 transition-colors hover:border-danger/60 hover:text-danger"
                  >
                    <TrashIcon />
                  </button>
                </div>
              </div>
              <div className="px-3 py-2 text-xs">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-semibold text-ink">{config.etiqueta(foto)}</span>
                  <span className="shrink-0 text-ink/40">{fechaCorta(foto.fecha)}</span>
                </div>
                {foto.nota ? (
                  <p className="mt-0.5 whitespace-pre-line text-ink/60">{foto.nota}</p>
                ) : (
                  <button onClick={() => setEditando(foto)} className="mt-0.5 text-ink/30 hover:text-accent">
                    + Agregar nota
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {pendientes && (
        <DetallesRadiografiaDialog
          titulo={config.dialogoSubir}
          subtitulo={pendientes.length === 1 ? "Se aplican a la imagen que vas a subir." : `Se aplican a las ${pendientes.length} imágenes que vas a subir; después puedes cambiarlas una por una.`}
          inicial={{}}
          textoGuardar="Subir"
          textos={config.textos}
          guardar={config.guardar}
          onCancelar={() => setPendientes(null)}
          onGuardar={(detalles) => void subir(pendientes, detalles)}
        />
      )}

      {editando && (
        <DetallesRadiografiaDialog
          titulo={config.dialogoEditar}
          inicial={{ tipo: editando.tipo, nota: editando.nota }}
          textoGuardar="Guardar"
          textos={config.textos}
          guardar={config.guardar}
          onCancelar={() => setEditando(null)}
          onGuardar={(detalles) => {
            onActualizar(editando, detalles);
            setEditando(null);
          }}
        />
      )}

      {fotoAEliminar && (
        <ConfirmarEliminar
          titulo={config.eliminarTitulo}
          mensaje={esPendiente(fotoAEliminar) ? MENSAJE_PENDIENTE_DESCARTAR : "Quedará guardada en la Papelera por si necesitas recuperarla."}
          onCancel={() => setFotoAEliminar(null)}
          onConfirm={() => {
            onRemove(fotoAEliminar);
            setFotoAEliminar(null);
          }}
        />
      )}
    </div>
  );
}

/** Serie intraoral: seis vistas fijas (superior, inferior, derecha, izquierda, anterior y acercamiento). Cada vista
 * muestra su foto más reciente; al subir otra queda la anterior como historial (para comparar antes y después). Las
 * fotos subidas antes de que existieran las vistas aparecen aparte, "sin clasificar", y se asignan con un selector. */
function IntraoralesCard({
  fotos,
  onAdd,
  onAsignar,
  onRemove,
}: {
  fotos: FotoPaciente[];
  onAdd: (files: File[], vista: VistaIntraoral) => Promise<void>;
  onAsignar: (foto: FotoPaciente, vista: VistaIntraoral) => void;
  onRemove: (foto: FotoPaciente) => void;
}) {
  const [subiendoVista, setSubiendoVista] = useState<VistaIntraoral | null>(null);
  const [error, setError] = useState("");
  const [fotoAEliminar, setFotoAEliminar] = useState<FotoPaciente | null>(null);
  const [anterioresAbiertas, setAnterioresAbiertas] = useState<Partial<Record<VistaIntraoral, boolean>>>({});
  const sinClasificar = fotosSinClasificar(fotos);
  const completadas = vistasCompletadas(fotos);

  const subir = async (files: File[], vista: VistaIntraoral) => {
    if (files.length === 0) return;
    setSubiendoVista(vista);
    setError("");
    try {
      await onAdd(files, vista);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudieron subir las fotos.");
    } finally {
      setSubiendoVista(null);
    }
  };

  const fechaCorta = (iso: string) => {
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("es-MX", { day: "2-digit", month: "short", year: "numeric" });
  };

  const entradaArchivo = (vista: VistaIntraoral) => (
    <input
      type="file"
      accept="image/*"
      multiple={vista === "acercamiento"}
      className="sr-only"
      disabled={subiendoVista !== null}
      onChange={(e) => {
        // Copia a un arreglo antes de limpiar el input (la FileList es la misma en vivo).
        const files = e.target.files ? Array.from(e.target.files) : [];
        e.target.value = "";
        void subir(files, vista);
      }}
    />
  );

  return (
    <div className="space-y-4 rounded-2xl border border-edge/10 bg-surface p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-ink/60">Fotografías Intraorales</h3>
          <p className="mt-1 text-xs text-ink/40">
            Serie de seis vistas. Al subir otra foto de una vista, la anterior queda como historial para comparar.
          </p>
        </div>
        <span
          className={`shrink-0 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold ${
            completadas === VISTAS_INTRAORALES.length ? "border-success/40 bg-success/10 text-success" : "border-edge/15 text-ink/60"
          }`}
        >
          {completadas} de {VISTAS_INTRAORALES.length} vistas
        </span>
      </div>

      {error && <p className="text-xs text-danger">{error}</p>}

      <div className="grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-4">
        {VISTAS_INTRAORALES.map((vista) => {
          const deVista = fotosDeVista(fotos, vista.id);
          const actual = deVista[0];
          const anteriores = deVista.slice(1);
          return (
            <div key={vista.id} className="flex flex-col gap-2" data-vista={vista.id}>
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-sm font-semibold text-ink">{vista.etiqueta}</span>
                {actual && <span className="text-[11px] text-ink/40">{fechaCorta(actual.fecha)}</span>}
              </div>
              <div className="relative aspect-[4/3] overflow-hidden rounded-xl border border-edge/10 bg-inset">
                {esPendiente(actual) && <InsigniaPendiente />}
                {actual ? (
                  <a href={actual.url} target="_blank" rel="noreferrer" title="Abrir imagen completa" className="block h-full w-full">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={actual.url} alt={`Intraoral ${vista.etiqueta.toLowerCase()}`} className="h-full w-full object-cover" />
                  </a>
                ) : (
                  <label className="flex h-full w-full cursor-pointer flex-col items-center justify-center gap-1 px-4 text-center text-ink/30 transition-colors hover:text-accent">
                    <UploadIcon />
                    <span className="text-xs font-medium">Falta esta vista</span>
                    <span className="text-[11px] leading-snug text-ink/30">{vista.ayuda}</span>
                    {entradaArchivo(vista.id)}
                  </label>
                )}
                {subiendoVista === vista.id && (
                  <div className="absolute inset-0 flex items-center justify-center bg-black/60 text-xs font-semibold text-white">Subiendo…</div>
                )}
              </div>
              {actual && (
                <div className="flex flex-wrap gap-2">
                  <label
                    className={`flex cursor-pointer items-center gap-2 rounded-lg border border-accent/40 px-3 py-1.5 text-xs font-semibold text-accent transition-colors hover:bg-accent/10 ${
                      subiendoVista !== null ? "pointer-events-none opacity-50" : ""
                    }`}
                  >
                    <UploadIcon />
                    Nueva foto
                    {entradaArchivo(vista.id)}
                  </label>
                  <a
                    href={actual.url}
                    download={actual.name}
                    className="flex items-center gap-2 rounded-lg border border-edge/15 px-3 py-1.5 text-xs font-semibold text-ink/70 transition-colors hover:bg-surface"
                  >
                    <DownloadIcon />
                    Descargar
                  </a>
                  <button
                    onClick={() => setFotoAEliminar(actual)}
                    className="flex items-center gap-2 rounded-lg border border-edge/15 px-3 py-1.5 text-xs font-semibold text-danger/80 transition-colors hover:bg-danger/10"
                  >
                    <TrashIcon />
                    Quitar
                  </button>
                </div>
              )}
              {anteriores.length > 0 && (
                <div>
                  <button
                    onClick={() => setAnterioresAbiertas((prev) => ({ ...prev, [vista.id]: !prev[vista.id] }))}
                    className="text-xs text-ink/50 hover:text-accent"
                  >
                    {anterioresAbiertas[vista.id] ? "Ocultar" : "Ver"} anteriores ({anteriores.length})
                  </button>
                  {anterioresAbiertas[vista.id] && (
                    <div className="mt-2 grid grid-cols-3 gap-2">
                      {anteriores.map((foto) => (
                        <div key={foto.id} className="space-y-1">
                          <a
                            href={foto.url}
                            target="_blank"
                            rel="noreferrer"
                            title="Abrir imagen completa"
                            className="block aspect-square overflow-hidden rounded-lg border border-edge/10 bg-inset"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={foto.url} alt={foto.name} className="h-full w-full object-cover" />
                          </a>
                          <div className="flex items-center justify-between gap-1 text-[10px] text-ink/40">
                            <span>{fechaCorta(foto.fecha)}</span>
                            <button onClick={() => setFotoAEliminar(foto)} title="Quitar" className="text-danger/70 hover:text-danger">
                              <TrashIcon />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {sinClasificar.length > 0 && (
        <div className="space-y-3 border-t border-edge/10 pt-4" data-sin-clasificar>
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wide text-ink/50">Sin clasificar ({sinClasificar.length})</h4>
            <p className="mt-0.5 text-xs text-ink/40">
              Se subieron antes de que existieran las seis vistas. Asigna cada una a la vista que le corresponde.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
            {sinClasificar.map((foto) => (
              <div key={foto.id} className="space-y-1.5">
                <a
                  href={foto.url}
                  target="_blank"
                  rel="noreferrer"
                  title="Abrir imagen completa"
                  className="block aspect-square overflow-hidden rounded-xl border border-edge/10 bg-inset"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={foto.url} alt={foto.name} className="h-full w-full object-cover" />
                </a>
                <div className="flex items-center gap-1.5">
                  <select
                    value=""
                    onChange={(e) => {
                      if (esVistaIntraoral(e.target.value)) onAsignar(foto, e.target.value);
                    }}
                    aria-label="Asignar a una vista"
                    className="min-w-0 flex-1 rounded-lg border border-edge/10 bg-field px-2 py-1 text-xs text-ink outline-none focus:border-accent/60"
                  >
                    <option value="">Asignar a…</option>
                    {VISTAS_INTRAORALES.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.etiqueta}
                      </option>
                    ))}
                  </select>
                  <button onClick={() => setFotoAEliminar(foto)} title="Quitar" className="shrink-0 text-danger/70 hover:text-danger">
                    <TrashIcon />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {fotoAEliminar && (
        <ConfirmarEliminar
          titulo="¿Quitar esta fotografía?"
          mensaje={esPendiente(fotoAEliminar) ? MENSAJE_PENDIENTE_DESCARTAR : "Quedará guardada en la Papelera por si necesitas recuperarla."}
          onCancel={() => setFotoAEliminar(null)}
          onConfirm={() => {
            onRemove(fotoAEliminar);
            setFotoAEliminar(null);
          }}
        />
      )}
    </div>
  );
}

export default function Fotografias({ patientId }: { patientId: string }) {
  const { clinicUid, miUid, setFotosPaciente, puedeEliminar } = usePatientData();
  // Las del expediente más las que esperan conexión en este dispositivo (marcadas como pendientes).
  const fotos = useFotosConPendientes(patientId);

  /** Sube la foto (o, sin conexión, la deja en la cola de este dispositivo). Devuelve la que ya quedó arriba, para que
   * quien llama la guarde en el expediente; una pendiente NO se guarda aquí: la cola la agrega cuando ya está subida. */
  const subir = async (
    carpeta: string,
    campo: CampoFotoCola,
    file: File,
    opciones?: { maxLado?: number; calidad?: number },
    extra?: Partial<Pick<FotoPaciente, "tipo" | "nota" | "vista">>
  ): Promise<FotoPaciente | null> => {
    if (!clinicUid) throw new Error("No se pudo identificar la clínica.");
    const r = await subirOEncolarFoto({ clinicUid, uid: miUid, patientId, carpeta, campo, file, opciones, extra });
    return r.pendiente ? null : r.foto;
  };

  const subirUna = async (carpeta: string, campo: "perfil" | "ineFrente" | "ineReverso", file: File, opciones?: { maxLado?: number }) => {
    const foto = await subir(carpeta, campo, file, opciones);
    if (foto) setFotosPaciente(patientId, (prev) => ({ ...prev, [campo]: foto }));
  };

  const subirVarias = async (
    carpeta: string,
    campo: "extraorales" | "intraorales" | "radiografias" | "documentos",
    files: File[],
    opciones?: { maxLado?: number; calidad?: number },
    extra?: Partial<Pick<FotoPaciente, "tipo" | "nota" | "vista">>
  ) => {
    const resultados = await Promise.all(files.map((file) => subir(carpeta, campo, file, opciones, extra)));
    const nuevas = resultados.filter((f): f is FotoPaciente => !!f);
    if (nuevas.length === 0) return;
    setFotosPaciente(patientId, (prev) => ({ ...prev, [campo]: [...(prev[campo] ?? []), ...nuevas] }));
  };

  /** Edita los datos de una foto que todavía espera conexión: el cambio va a la cola, porque aún no está en el expediente. */
  const editarPendiente = async (foto: FotoPaciente, transformar: (f: FotoPaciente) => FotoPaciente) => {
    const tarea = (await obtenerTarea(idTareaDeFoto(foto.id))) as TareaFoto | undefined;
    if (!tarea) return;
    const { url: _url, ...registro } = transformar({ ...tarea.registro, url: "" });
    void _url;
    await actualizarTarea<TareaFoto>(tarea.id, { registro });
  };

  /** Quitar una foto ya NO borra el archivo de Storage (antes sí, para
   * siempre): su registro se guarda en la Papelera y, en el mismo batch, se
   * quita del expediente (ver archivarYQuitarFoto). Si la copia no se puede
   * guardar, la foto se queda donde estaba. Una foto que aún espera conexión
   * no está en el expediente ni en Storage: solo se descarta de la cola. */
  const quitarFoto = (campo: CampoFoto, foto: FotoPaciente) => {
    if (!clinicUid) return;
    if (esPendiente(foto)) {
      void quitarTarea(idTareaDeFoto(foto.id));
      return;
    }
    if (!puedeEliminar) {
      alert(MENSAJE_ROL_SIN_PERMISO_ELIMINAR);
      return;
    }
    archivarYQuitarFoto(clinicUid, patientId, campo, foto).catch((err) => {
      console.error("No se pudo quitar la foto", err);
      alert(
        "No se pudo quitar la foto: antes de quitarla MO guarda una copia en la Papelera y esa copia no se pudo guardar. La foto sigue en el expediente."
      );
    });
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-edge/10 bg-surface p-6">
        <h3 className="mb-4 text-sm font-semibold uppercase tracking-wide text-ink/60">Foto de Perfil</h3>
        <SingleUploadCard
          label=""
          redonda
          foto={fotos.perfil}
          ayuda="JPG o PNG. Se usará como identificación visual del expediente."
          onUpload={(file) => subirUna("perfil", "perfil", file, { maxLado: 600 })}
          onRemove={() => {
            if (fotos.perfil) quitarFoto("perfil", fotos.perfil);
          }}
        />
      </div>

      <div className="rounded-2xl border border-edge/10 bg-surface p-6">
        <div className="mb-4">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-ink/60">Identificación Oficial (INE)</h3>
          <p className="mt-1 text-xs text-ink/40">
            Documento de identidad del paciente, para el expediente — captura ambos lados si es posible.
          </p>
        </div>
        <div className="flex flex-col gap-6 sm:flex-row">
          <SingleUploadCard
            label="Frente"
            foto={fotos.ineFrente}
            ayuda="Foto clara del anverso de la INE."
            onUpload={(file) => subirUna("ine", "ineFrente", file)}
            onRemove={() => {
              if (fotos.ineFrente) quitarFoto("ineFrente", fotos.ineFrente);
            }}
          />
          <SingleUploadCard
            label="Reverso"
            foto={fotos.ineReverso}
            ayuda="Foto clara del reverso de la INE."
            onUpload={(file) => subirUna("ine", "ineReverso", file)}
            onRemove={() => {
              if (fotos.ineReverso) quitarFoto("ineReverso", fotos.ineReverso);
            }}
          />
        </div>
      </div>

      <GalleryUploadCard
        title="Fotografías Extraorales"
        fotos={fotos.extraorales}
        onAdd={(files) => subirVarias("extraorales", "extraorales", files)}
        onRemove={(foto) => quitarFoto("extraorales", foto)}
      />

      <IntraoralesCard
        fotos={fotos.intraorales}
        onAdd={(files, vista) => subirVarias("intraorales", "intraorales", files, { maxLado: 2000 }, { vista })}
        onAsignar={(foto, vista) => {
          if (esPendiente(foto)) {
            void editarPendiente(foto, (f) => conVista(f, vista));
            return;
          }
          setFotosPaciente(patientId, (prev) => ({
            ...prev,
            intraorales: prev.intraorales.map((f) => (f.id === foto.id ? conVista(f, vista) : f)),
          }));
        }}
        onRemove={(foto) => quitarFoto("intraorales", foto)}
      />

      <FotosConDetallesCard
        config={CONFIG_RADIOGRAFIAS}
        fotos={fotos.radiografias ?? []}
        onAdd={(files, detalles) =>
          subirVarias("radiografias", "radiografias", files, { maxLado: 2400, calidad: 0.9 }, detallesParaGuardar(detalles))
        }
        onActualizar={(foto, detalles) => {
          if (esPendiente(foto)) {
            void editarPendiente(foto, (f) => conDetallesRadiografia(f, detalles));
            return;
          }
          setFotosPaciente(patientId, (prev) => ({
            ...prev,
            radiografias: (prev.radiografias ?? []).map((r) => (r.id === foto.id ? conDetallesRadiografia(r, detalles) : r)),
          }));
        }}
        onRemove={(foto) => quitarFoto("radiografias", foto)}
      />

      <FotosConDetallesCard
        config={CONFIG_DOCUMENTOS}
        fotos={fotos.documentos ?? []}
        onAdd={(files, detalles) =>
          subirVarias("documentos", "documentos", files, { maxLado: 2400, calidad: 0.9 }, detallesDocumentoParaGuardar(detalles))
        }
        onActualizar={(foto, detalles) => {
          if (esPendiente(foto)) {
            void editarPendiente(foto, (f) => conDetallesDocumento(f, detalles));
            return;
          }
          setFotosPaciente(patientId, (prev) => ({
            ...prev,
            documentos: (prev.documentos ?? []).map((d) => (d.id === foto.id ? conDetallesDocumento(d, detalles) : d)),
          }));
        }}
        onRemove={(foto) => quitarFoto("documentos", foto)}
      />
    </div>
  );
}
