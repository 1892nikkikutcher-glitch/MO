"use client";

import { useState, type ReactNode } from "react";
import { usePatientData } from "@/context/PatientDataContext";
import ConfirmarEliminar from "@/components/ConfirmarEliminar";
import {
  LIMITE_FORMATOS_PERSONALIZADOS,
  VARIABLES_FORMATO_PERSONALIZADO,
  conFormatoActualizado,
  formatoPersonalizadoNuevo,
  limpiarFormatosPersonalizados,
  marcadoresDesconocidos,
  renderPlantilla,
  formatosWhatsAppInicial,
  type FormatoPersonalizado,
} from "@/lib/formatosWhatsapp";

const textareaClass =
  "w-full rounded-lg border border-edge/10 bg-field px-3 py-2 text-sm text-ink placeholder-ink/30 outline-none focus:border-accent/60 font-mono";

const VISTA_PREVIA_VARS = {
  clinica: "Sonríe X Todos Dental",
  paciente: "María Fernanda López",
  fecha: "12 de agosto de 2026",
  hora: "05:30 PM",
  procedimiento: "Limpieza dental",
  costo: "$1,200",
  medico: "Dr. Ricardo Salazar",
  formaPago: "Tarjeta",
  conceptos: "- Limpieza dental: $1,200",
  total: "$1,200",
  proximaCita: "\n\nSu próxima cita es el 20 de agosto de 2026 a las 11:00 AM.",
  saldoCashback: "\n\n💰 Tu saldo de recompensas: *$60*.",
};

function PlantillaEditor({
  titulo,
  descripcion,
  valorInicial,
  valorOriginal,
  onGuardar,
}: {
  titulo: string;
  descripcion: ReactNode;
  valorInicial: string;
  /** El texto con el que MO trae este formato de fábrica: permite volver a él si se corrigió mal. */
  valorOriginal: string;
  onGuardar: (texto: string) => void;
}) {
  const [texto, setTexto] = useState(valorInicial);
  const [guardado, setGuardado] = useState(false);
  const [confirmandoRestaurar, setConfirmandoRestaurar] = useState(false);

  return (
    <>
      <div className="space-y-4 rounded-2xl border border-edge/10 bg-surface p-6">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-ink/60">{titulo}</h3>
        <p className="text-xs text-ink/40">{descripcion}</p>
        <textarea
          value={texto}
          onChange={(e) => {
            setTexto(e.target.value);
            setGuardado(false);
          }}
          rows={12}
          className={textareaClass}
        />
        <div className="flex items-center gap-3">
          <button
            onClick={() => {
              onGuardar(texto);
              setGuardado(true);
            }}
            className="rounded-lg border border-accent/60 bg-accent/15 px-4 py-2 text-sm font-semibold text-accent transition-opacity hover:bg-accent/25"
          >
            Guardar Formato
          </button>
          {guardado && <span className="text-sm text-success">Formato guardado</span>}
          {texto !== valorOriginal && (
            <button
              onClick={() => setConfirmandoRestaurar(true)}
              className="ml-auto text-xs font-semibold text-ink/50 underline-offset-2 hover:text-accent hover:underline"
            >
              Restaurar el texto original
            </button>
          )}
        </div>
      </div>

      <VistaPrevia texto={texto} />

      {confirmandoRestaurar && (
        <ConfirmarEliminar
          titulo="¿Restaurar el texto original?"
          mensaje={`El formato «${titulo}» volverá al texto con el que MO lo trae. Se pierde lo que habías corregido.`}
          confirmLabel="Restaurar"
          onCancel={() => setConfirmandoRestaurar(false)}
          onConfirm={() => {
            setConfirmandoRestaurar(false);
            setTexto(valorOriginal);
            onGuardar(valorOriginal);
            setGuardado(true);
          }}
        />
      )}
    </>
  );
}

function VistaPrevia({ texto }: { texto: string }) {
  return (
    <div className="space-y-3 rounded-2xl border border-edge/10 bg-surface p-6">
      <h3 className="text-sm font-semibold uppercase tracking-wide text-ink/60">Vista Previa</h3>
      <p className="text-xs text-ink/40">Con datos de ejemplo, tal como llegaría al paciente.</p>
      <div className="whitespace-pre-wrap rounded-lg border border-edge/10 bg-inset p-4 text-sm text-ink/80">
        {renderPlantilla(texto, VISTA_PREVIA_VARS)}
      </div>
    </div>
  );
}

const CLAVES_CONOCIDAS = VARIABLES_FORMATO_PERSONALIZADO.map((v) => v.clave);

/** Un formato propio de la clínica: nombre + texto, con vista previa, guardar y eliminar. */
function FormatoPropioEditor({
  formato,
  onGuardar,
  onEliminar,
}: {
  formato: FormatoPersonalizado;
  onGuardar: (f: FormatoPersonalizado) => void;
  onEliminar: () => void;
}) {
  const [nombre, setNombre] = useState(formato.nombre);
  const [texto, setTexto] = useState(formato.texto);
  const [guardado, setGuardado] = useState(false);
  const [error, setError] = useState("");
  const [eliminando, setEliminando] = useState(false);
  const desconocidos = marcadoresDesconocidos(texto, CLAVES_CONOCIDAS);

  const guardar = () => {
    if (!texto.trim()) {
      setError("Escribe el texto del mensaje.");
      return;
    }
    setError("");
    onGuardar({ id: formato.id, nombre: nombre.trim() || "Formato sin nombre", texto });
    setGuardado(true);
  };

  return (
    <>
      <div className="space-y-3 rounded-2xl border border-edge/10 bg-surface p-6">
        <label className="block text-xs font-semibold uppercase tracking-wide text-ink/60" htmlFor={`nombre-${formato.id}`}>
          Nombre del formato
        </label>
        <input
          id={`nombre-${formato.id}`}
          value={nombre}
          maxLength={60}
          onChange={(e) => {
            setNombre(e.target.value);
            setGuardado(false);
          }}
          placeholder="Ej. Indicaciones después de una extracción"
          className="w-full rounded-lg border border-edge/10 bg-field px-3 py-2 text-sm text-ink placeholder-ink/30 outline-none focus:border-accent/60"
        />
        <textarea
          value={texto}
          aria-label={`Texto del formato ${nombre}`}
          onChange={(e) => {
            setTexto(e.target.value);
            setGuardado(false);
            setError("");
          }}
          rows={10}
          className={textareaClass}
        />
        {desconocidos.length > 0 && (
          <p className="text-xs text-warning">
            Estos marcadores no se rellenan solos y llegarían tal cual:{" "}
            {desconocidos.map((d) => `{{${d}}}`).join(", ")}. Revisa que estén escritos igual que en la lista de abajo.
          </p>
        )}
        {error && <p className="text-xs text-danger">{error}</p>}
        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={guardar}
            className="rounded-lg border border-accent/60 bg-accent/15 px-4 py-2 text-sm font-semibold text-accent transition-opacity hover:bg-accent/25"
          >
            Guardar Formato
          </button>
          {guardado && <span className="text-sm text-success">Formato guardado</span>}
          <button onClick={() => setEliminando(true)} className="ml-auto text-xs font-semibold text-danger/80 hover:underline">
            Eliminar este formato
          </button>
        </div>
      </div>

      <VistaPrevia texto={texto} />

      {eliminando && (
        <ConfirmarEliminar
          titulo="¿Eliminar este formato?"
          mensaje={`«${nombre.trim() || "Formato sin nombre"}» dejará de aparecer para enviarlo a tus pacientes. Los mensajes que ya enviaste no cambian.`}
          onCancel={() => setEliminando(false)}
          onConfirm={() => {
            setEliminando(false);
            onEliminar();
          }}
        />
      )}
    </>
  );
}

export default function FormatosWhatsApp() {
  const { miRol, formatosWhatsapp, setFormatosWhatsapp } = usePatientData();
  const propios = formatosWhatsapp.personalizados ?? [];

  if (miRol !== "admin") {
    return (
      <div className="rounded-2xl border border-edge/10 bg-surface p-10 text-center text-sm text-ink/50">
        Solo el dueño de la clínica puede editar los formatos de WhatsApp.
      </div>
    );
  }

  return (
    <div className="space-y-10">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <PlantillaEditor
          titulo="Confirmación de Cita"
          valorInicial={formatosWhatsapp.confirmacionCita}
          valorOriginal={formatosWhatsAppInicial.confirmacionCita}
          onGuardar={(texto) => setFormatosWhatsapp((prev) => ({ ...prev, confirmacionCita: texto }))}
          descripcion={
            <>
              Este es el mensaje que se envía al paciente desde el ícono de WhatsApp en Nueva Cita y
              Editar Cita — se manda de forma individual, paciente por paciente, para poder
              especificar su hora, fecha, procedimiento y costo exactos. Usa{" "}
              <code className="text-accent">{"{{clinica}}"}</code>,{" "}
              <code className="text-accent">{"{{paciente}}"}</code>,{" "}
              <code className="text-accent">{"{{fecha}}"}</code>,{" "}
              <code className="text-accent">{"{{hora}}"}</code>,{" "}
              <code className="text-accent">{"{{procedimiento}}"}</code> y{" "}
              <code className="text-accent">{"{{costo}}"}</code> — se rellenan solos con los datos
              reales de la cita. Un asterisco antes y después de una palabra la pone en{" "}
              <strong>negritas</strong> en WhatsApp.
            </>
          }
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <PlantillaEditor
          titulo="Encuesta de Satisfacción"
          valorInicial={formatosWhatsapp.encuestaSatisfaccion ?? formatosWhatsAppInicial.encuestaSatisfaccion}
          valorOriginal={formatosWhatsAppInicial.encuestaSatisfaccion}
          onGuardar={(texto) => setFormatosWhatsapp((prev) => ({ ...prev, encuestaSatisfaccion: texto }))}
          descripcion={
            <>
              Se envía desde Reportes → Encuestas después de que una cita queda marcada como
              Atendida. La respuesta del paciente llega directo al chat de WhatsApp — regístrala ahí
              mismo en Encuestas. Usa <code className="text-accent">{"{{clinica}}"}</code>,{" "}
              <code className="text-accent">{"{{paciente}}"}</code> y{" "}
              <code className="text-accent">{"{{procedimiento}}"}</code>.
            </>
          }
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <PlantillaEditor
          titulo="Recibo de Pago"
          valorInicial={formatosWhatsapp.reciboPago ?? formatosWhatsAppInicial.reciboPago}
          valorOriginal={formatosWhatsAppInicial.reciboPago}
          onGuardar={(texto) => setFormatosWhatsapp((prev) => ({ ...prev, reciboPago: texto }))}
          descripcion={
            <>
              Se envía desde el ícono de WhatsApp al registrar un pago, o para reenviar un
              comprobante ya guardado. Usa <code className="text-accent">{"{{clinica}}"}</code>,{" "}
              <code className="text-accent">{"{{paciente}}"}</code>,{" "}
              <code className="text-accent">{"{{fecha}}"}</code>,{" "}
              <code className="text-accent">{"{{medico}}"}</code>,{" "}
              <code className="text-accent">{"{{formaPago}}"}</code>,{" "}
              <code className="text-accent">{"{{conceptos}}"}</code> y{" "}
              <code className="text-accent">{"{{total}}"}</code> — se rellenan solos con los datos
              reales del pago. <code className="text-accent">{"{{proximaCita}}"}</code> se rellena
              sola con la siguiente cita agendada del paciente (o queda vacía si no tiene ninguna), y{" "}
              <code className="text-accent">{"{{saldoCashback}}"}</code> con el saldo de recompensas del paciente
              (vacía si no tiene). Si tu mensaje no la incluye, el saldo se agrega solo después de la próxima cita.
            </>
          }
        />
      </div>

      <section aria-label="Tus formatos propios" className="space-y-6">
        <div className="space-y-2">
          <h2 className="text-lg font-semibold text-ink">Tus formatos propios</h2>
          <p className="max-w-3xl text-sm text-ink/60">
            Agrega los mensajes que más repites con tus pacientes: indicaciones después de un tratamiento, recordatorio de
            limpieza, aviso de saldo pendiente… Se envían desde el expediente de cada paciente, con el botón{" "}
            <strong>Enviar formato</strong>. Estos marcadores se rellenan solos:{" "}
            {VARIABLES_FORMATO_PERSONALIZADO.map((v, i) => (
              <span key={v.clave}>
                {i > 0 && ", "}
                <code className="text-accent">{`{{${v.clave}}}`}</code> ({v.ayuda})
              </span>
            ))}
            . Un asterisco antes y después de una palabra la pone en <strong>negritas</strong> en WhatsApp.
          </p>
        </div>

        {propios.length === 0 && (
          <p className="rounded-2xl border border-dashed border-edge/20 bg-surface p-6 text-sm text-ink/50">
            Todavía no agregas ningún formato propio.
          </p>
        )}

        {propios.map((formato) => (
          <div key={formato.id} className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <FormatoPropioEditor
              formato={formato}
              onGuardar={(f) =>
                setFormatosWhatsapp((prev) => ({
                  ...prev,
                  personalizados: limpiarFormatosPersonalizados(conFormatoActualizado(prev.personalizados, f)),
                }))
              }
              onEliminar={() =>
                setFormatosWhatsapp((prev) => ({
                  ...prev,
                  personalizados: (prev.personalizados ?? []).filter((x) => x.id !== formato.id),
                }))
              }
            />
          </div>
        ))}

        <button
          onClick={() =>
            setFormatosWhatsapp((prev) => ({
              ...prev,
              personalizados: [...(prev.personalizados ?? []), formatoPersonalizadoNuevo()],
            }))
          }
          disabled={propios.length >= LIMITE_FORMATOS_PERSONALIZADOS}
          className="rounded-lg border border-accent/60 bg-accent/15 px-4 py-2 text-sm font-semibold text-accent transition-opacity hover:bg-accent/25 disabled:opacity-50"
        >
          + Agregar formato
        </button>
        {propios.length >= LIMITE_FORMATOS_PERSONALIZADOS && (
          <p className="text-xs text-ink/50">Llegaste al máximo de {LIMITE_FORMATOS_PERSONALIZADOS} formatos propios.</p>
        )}
      </section>
    </div>
  );
}
