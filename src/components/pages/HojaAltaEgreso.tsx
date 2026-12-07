"use client";

import { useState } from "react";
import { usePatientData } from "@/context/PatientDataContext";
import PieConsultorio from "@/components/PieConsultorio";
import { calcularEdadDetallada, identidadDoctorDe } from "@/lib/patientData";
import { manejarCambioNombre } from "@/lib/textoNombre";
import { toISODate } from "@/lib/agendaHelpers";
import {
  CONFIG_TIPOS_HOJA_ALTA,
  TIPOS_HOJA_ALTA,
  declaracionHojaAlta,
  type TipoHojaAlta,
} from "@/lib/hojaAltaEgreso";

type Patient = {
  id: string;
  name: string;
  phone: string;
  birthDate: string;
  nombreTutor?: string;
};

const inputClass =
  "w-full rounded-lg border border-edge/10 bg-field px-3 py-2 text-sm text-ink outline-none focus:border-accent/60";

function todayFormatted() {
  const d = new Date();
  return {
    dia: d.toLocaleDateString("es-MX", { day: "2-digit" }),
    mes: d.toLocaleDateString("es-MX", { month: "long" }),
    anio: d.toLocaleDateString("es-MX", { year: "numeric" }),
  };
}

function nowFormatted() {
  return new Date().toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" });
}

/** Un cuadro de texto del formulario que además se imprime con su título. */
function CampoTexto({
  etiqueta,
  valor,
  onChange,
  placeholder,
  filas = 3,
}: {
  etiqueta: string;
  valor: string;
  onChange: (v: string) => void;
  placeholder?: string;
  filas?: number;
}) {
  return (
    <div className="sm:col-span-2">
      <label className="mb-1 block text-xs font-medium text-ink/60">{etiqueta}</label>
      <textarea
        value={valor}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        rows={filas}
        className={`${inputClass} resize-none`}
      />
    </div>
  );
}

/** Bloque impreso: título y, abajo, lo escrito (o renglones en blanco para llenar a mano). */
function BloqueImpreso({ titulo, texto }: { titulo: string; texto: string }) {
  return (
    <div className="mt-3 print:mt-1.5">
      <h3 className="text-xs font-bold uppercase print:text-[10px]">{titulo}</h3>
      <div className="mt-0.5 min-h-[2.5rem] whitespace-pre-line border-b border-dashed border-black/40 text-[13px] print:min-h-[1.6rem] print:text-[10.5px]">
        {texto}
      </div>
    </div>
  );
}

export default function HojaAltaEgreso({
  patient,
  onVolver,
}: {
  patient: Patient;
  onVolver?: () => void;
}) {
  const { clinicInfo, recursos, citas } = usePatientData();
  const medicos = recursos.filter((r) => r.tipo === "medico");
  const esMenorDeEdad = (calcularEdadDetallada(patient.birthDate)?.years ?? 18) < 18;
  const fechaInicial = todayFormatted();

  const [tipo, setTipo] = useState<TipoHojaAlta>("conclusion");
  const [dia, setDia] = useState(fechaInicial.dia);
  const [mes, setMes] = useState(fechaInicial.mes);
  const [anio, setAnio] = useState(fechaInicial.anio);
  const [hora, setHora] = useState(nowFormatted());
  // Igual que en los consentimientos: se sugiere el médico de la cita más cercana del paciente
  // para que el nombre y la cédula sean los de quien realmente lo atendió. Siempre es editable.
  const [medico, setMedico] = useState(() => {
    const hoyISO = toISODate(new Date());
    const citasPaciente = citas.filter((c) => c.patientId === patient.id && c.estatus !== "Cancelada");
    const proxima = citasPaciente
      .filter((c) => c.fecha >= hoyISO)
      .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.horaInicio.localeCompare(b.horaInicio))[0];
    const pasada = citasPaciente.filter((c) => c.fecha < hoyISO).sort((a, b) => b.fecha.localeCompare(a.fecha))[0];
    const citaRelevante = proxima ?? pasada;
    const sugerido = citaRelevante?.medicoId ? recursos.find((r) => r.id === citaRelevante.medicoId)?.nombre : undefined;
    return sugerido || medicos[0]?.nombre || "";
  });
  const cedula = identidadDoctorDe(medico, recursos).cedulaProfesional;

  const [motivoAtencion, setMotivoAtencion] = useState("");
  const [tratamientoHecho, setTratamientoHecho] = useState("");
  const [tratamientoPendiente, setTratamientoPendiente] = useState("");
  const [motivoPaciente, setMotivoPaciente] = useState("");
  const [intentosContacto, setIntentosContacto] = useState("");
  const [indicaciones, setIndicaciones] = useState("");
  const [nombreFirmante, setNombreFirmante] = useState(esMenorDeEdad ? patient.nombreTutor || "" : patient.name);
  const [parentesco, setParentesco] = useState(esMenorDeEdad ? "Madre/Padre/Tutor" : "Titular");
  const [testigo1, setTestigo1] = useState("");
  const [testigo2, setTestigo2] = useState("");

  const config = CONFIG_TIPOS_HOJA_ALTA[tipo];
  const declaracion = declaracionHojaAlta(tipo, {
    paciente: patient.name,
    medico,
    clinica: clinicInfo?.nombre,
    firmante: config.firmaPaciente ? nombreFirmante : undefined,
  });

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 rounded-2xl border border-edge/10 bg-surface p-6 sm:grid-cols-2 print:hidden">
        <div className="sm:col-span-2">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-ink/60">Datos de la hoja de alta</h3>
          <p className="mt-1 text-xs text-ink/40">
            Deja constancia de cómo terminó la atención del paciente. Elige el motivo del alta y llena lo que
            corresponda; lo que dejes vacío se imprime con renglones para completarlo a mano.
          </p>
        </div>

        <div className="sm:col-span-2">
          <label className="mb-1 block text-xs font-medium text-ink/60">Motivo del alta</label>
          <select
            value={tipo}
            onChange={(e) => setTipo(e.target.value as TipoHojaAlta)}
            aria-label="Motivo del alta"
            className={inputClass}
          >
            {TIPOS_HOJA_ALTA.map((t) => (
              <option key={t} value={t}>
                {CONFIG_TIPOS_HOJA_ALTA[t].etiqueta}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-ink/60">Día</label>
          <input type="text" value={dia} onChange={(e) => setDia(e.target.value)} className={inputClass} />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-ink/60">Mes</label>
          <input type="text" value={mes} onChange={(e) => setMes(e.target.value)} className={inputClass} />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-ink/60">Año</label>
          <input type="text" value={anio} onChange={(e) => setAnio(e.target.value)} className={inputClass} />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-ink/60">Hora</label>
          <input type="text" value={hora} onChange={(e) => setHora(e.target.value)} className={inputClass} />
        </div>

        <div className="sm:col-span-2">
          <label className="mb-1 block text-xs font-medium text-ink/60">Médico que atiende</label>
          {medicos.length > 0 ? (
            <select value={medico} onChange={(e) => setMedico(e.target.value)} className={inputClass}>
              {!medicos.some((m) => m.nombre === medico) && medico && <option value={medico}>{medico}</option>}
              {medicos.map((m) => (
                <option key={m.id} value={m.nombre}>
                  {m.nombre}
                </option>
              ))}
            </select>
          ) : (
            <input type="text" value={medico} onChange={(e) => setMedico(e.target.value)} className={inputClass} />
          )}
        </div>

        <CampoTexto
          etiqueta="Motivo de la atención y diagnóstico"
          valor={motivoAtencion}
          onChange={setMotivoAtencion}
          placeholder="Ej. Dolor en OD 36; caries profunda con pulpitis irreversible."
        />
        <CampoTexto
          etiqueta={config.etiquetaHecho}
          valor={tratamientoHecho}
          onChange={setTratamientoHecho}
          placeholder="Ej. Tratamiento de conductos y corona en OD 36; limpieza dental."
        />
        {config.pideTratamientoPendiente && (
          <CampoTexto
            etiqueta="Tratamiento pendiente o no concluido"
            valor={tratamientoPendiente}
            onChange={setTratamientoPendiente}
            placeholder="Ej. Falta la corona definitiva en OD 36 y la resina en OD 46."
          />
        )}
        {config.pideMotivoPaciente && (
          <CampoTexto
            etiqueta="Motivo que da el paciente para no continuar"
            valor={motivoPaciente}
            onChange={setMotivoPaciente}
            placeholder="Ej. Por motivos económicos; cambio de domicilio; prefiere atenderse en otro lugar."
          />
        )}
        {config.pideIntentosContacto && (
          <CampoTexto
            etiqueta="Última cita atendida e intentos de localización (fecha y medio)"
            valor={intentosContacto}
            onChange={setIntentosContacto}
            placeholder="Ej. Última cita 12/08/2026. Llamadas 20/08 y 27/08; WhatsApp 03/09; sin respuesta."
            filas={4}
          />
        )}
        <CampoTexto
          etiqueta={tipo === "conclusion" ? "Indicaciones y seguimiento recomendado" : "Recomendaciones al paciente"}
          valor={indicaciones}
          onChange={setIndicaciones}
          placeholder={
            tipo === "conclusion"
              ? "Ej. Revisión cada 6 meses; técnica de cepillado y uso de hilo dental."
              : "Ej. Acudir a valoración en cuanto pueda; si hay dolor o inflamación, atenderse de inmediato."
          }
        />

        {config.firmaPaciente && (
          <>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink/60">
                Nombre del paciente o representante legal
              </label>
              <input
                type="text"
                value={nombreFirmante}
                onChange={(e) => manejarCambioNombre(e, setNombreFirmante)}
                className={inputClass}
              />
              {esMenorDeEdad && (
                <p className="mt-1 text-xs text-accent/70">
                  Paciente menor de edad — se llenó con el tutor de Datos del Paciente. Verifica o corrígelo antes de
                  imprimir.
                </p>
              )}
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink/60">Parentesco</label>
              <input
                type="text"
                value={parentesco}
                onChange={(e) => setParentesco(e.target.value)}
                placeholder="Titular, madre, padre, tutor..."
                className={inputClass}
              />
            </div>
          </>
        )}

        <div>
          <label className="mb-1 block text-xs font-medium text-ink/60">
            Testigo 1 {tipo === "abandono" ? "" : "(opcional)"}
          </label>
          <input
            type="text"
            value={testigo1}
            onChange={(e) => manejarCambioNombre(e, setTestigo1)}
            className={inputClass}
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-ink/60">Testigo 2 (opcional)</label>
          <input
            type="text"
            value={testigo2}
            onChange={(e) => manejarCambioNombre(e, setTestigo2)}
            className={inputClass}
          />
        </div>

        <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
          {onVolver && (
            <button onClick={onVolver} className="text-sm font-medium text-accent hover:text-accent">
              ← Volver a Documentos
            </button>
          )}
          <button
            onClick={() => window.print()}
            className="ml-auto rounded-lg border border-accent/60 bg-accent/15 py-2.5 px-6 text-sm font-semibold text-accent transition-opacity hover:bg-accent/25"
          >
            Imprimir para firmar con pluma
          </button>
        </div>
      </div>

      <div className="rounded-2xl bg-white p-8 text-black shadow-lg print:rounded-none print:p-0 print:shadow-none">
        <h2 className="text-center text-base font-bold uppercase tracking-wide print:text-sm">{config.titulo}</h2>
        <div className="mt-3 text-center text-sm leading-snug print:mt-1.5 print:text-xs">
          <p className="font-semibold">{medico || "Consultorio dental"}</p>
          {cedula && <p>Cédula profesional {cedula}</p>}
          <PieConsultorio medico={medico} />
        </div>

        <p className="mt-4 text-sm print:mt-2 print:text-xs">
          Fecha: <span className="font-medium">{dia}</span> de <span className="font-medium">{mes}</span> del{" "}
          <span className="font-medium">{anio}</span> &nbsp;&nbsp; Hora: <span className="font-medium">{hora}</span>
        </p>
        <p className="text-sm print:text-xs">
          Paciente: <span className="font-medium">{patient.name}</span>
        </p>

        <BloqueImpreso titulo="Motivo de la atención y diagnóstico" texto={motivoAtencion} />
        <BloqueImpreso titulo={config.etiquetaHecho} texto={tratamientoHecho} />
        {config.pideTratamientoPendiente && (
          <BloqueImpreso titulo="Tratamiento pendiente o no concluido" texto={tratamientoPendiente} />
        )}
        {config.pideMotivoPaciente && (
          <BloqueImpreso titulo="Motivo que da el paciente para no continuar" texto={motivoPaciente} />
        )}
        {config.pideIntentosContacto && (
          <BloqueImpreso titulo="Última cita atendida e intentos de localización" texto={intentosContacto} />
        )}
        <BloqueImpreso
          titulo={tipo === "conclusion" ? "Indicaciones y seguimiento recomendado" : "Recomendaciones al paciente"}
          texto={indicaciones}
        />

        <h3 className="mt-4 text-sm font-bold uppercase print:mt-2 print:text-xs">
          {config.firmaPaciente ? "Declaración" : "Constancia"}
        </h3>
        <p className="mt-1 whitespace-pre-line text-justify text-[13px] leading-relaxed print:text-[10.5px] print:leading-snug">
          {declaracion}
        </p>

        <div className="mt-10 grid grid-cols-2 gap-x-10 gap-y-10 text-center text-[11px] print:mt-5 print:gap-x-8 print:gap-y-5 print:text-[9.5px]">
          <div>
            <div className="mb-1 h-12 border-b border-black print:h-8" />
            <p>Firma {medico || "del profesional"}</p>
            {cedula && <p className="mt-1 font-medium">Cédula profesional {cedula}</p>}
          </div>
          {config.firmaPaciente && (
            <div>
              <div className="mb-1 h-12 border-b border-black print:h-8" />
              <p>Nombre y firma del paciente o representante legal y parentesco</p>
              <p className="mt-1 font-medium">
                {nombreFirmante} — {parentesco}
              </p>
            </div>
          )}
          <div>
            <div className="mb-1 h-12 border-b border-black print:h-8" />
            <p>Nombre y firma del testigo</p>
            {testigo1 && <p className="mt-1 font-medium">{testigo1}</p>}
          </div>
          <div>
            <div className="mb-1 h-12 border-b border-black print:h-8" />
            <p>Nombre y firma del testigo</p>
            {testigo2 && <p className="mt-1 font-medium">{testigo2}</p>}
          </div>
        </div>
      </div>
    </div>
  );
}
