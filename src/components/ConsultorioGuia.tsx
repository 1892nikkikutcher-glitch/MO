"use client";

import { useState } from "react";
import { doc, setDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { usePatientData } from "@/context/PatientDataContext";
import { confirmarHorarioPuro } from "@/lib/horarioAtencion";
import { mismoNombre } from "@/lib/migracionIdentidadDoctor";
import { ID_MEDICO_ADMINISTRADOR } from "@/lib/medicoAdministrador";
import { elegirColorDisponible, type Recurso } from "@/lib/patientData";
import { manejarCambioNombre } from "@/lib/textoNombre";
import { TITULOS_SUGERIDOS } from "@/lib/encabezadoClinica";
import { validarHorarioGuia } from "@/lib/consultorioGuia";

const inputClass =
  "w-full rounded-lg border border-edge/10 bg-field px-3 py-2 text-sm text-ink placeholder-ink/30 outline-none focus:border-accent/60";

/** Espera máxima de un guardado. Sin red, Firestore deja la escritura en cola y la promesa nunca termina: sin este
 * límite la guía se quedaría «Guardando…» para siempre en vez de avisar que no se guardó. */
const ESPERA_GUARDADO_MS = 15000;

function conLimite<T>(promesa: Promise<T>): Promise<T> {
  return new Promise<T>((resolver, rechazar) => {
    const t = setTimeout(() => rechazar(new Error("tiempo agotado")), ESPERA_GUARDADO_MS);
    promesa.then(
      (v) => {
        clearTimeout(t);
        resolver(v);
      },
      (e) => {
        clearTimeout(t);
        rechazar(e);
      },
    );
  });
}

type QuienAtiende = "yo" | "otra";

/** Formulario corto de «Configura tu consultorio»: los datos mínimos para que MO funcione (nombre, teléfono, horario y
 * quién atiende). Guarda en los mismos documentos que la pantalla Administración → Consultorio (clinics/{id},
 * config/horario y recursos), así que lo capturado aquí se ve y se edita allá. Todo se espera: si algo no se guarda se
 * avisa y se queda en esta pantalla; la tarea solo cuenta como hecha cuando los datos ya quedaron guardados. */
export default function ConsultorioGuia({
  onGuardado,
  onCancelar,
  onVerTodo,
}: {
  /** Recibe el id del médico que atiende (el que la cita conservará). */
  onGuardado: (medicoId: string) => void;
  onCancelar: () => void;
  /** Abre la pantalla completa de Consultorio, con todos los campos. */
  onVerTodo: () => void;
}) {
  const { clinicUid, miUid, miRol, clinicInfo, horario, recursos } = usePatientData();
  const medicos = recursos.filter((r) => r.tipo === "medico");

  const [nombre, setNombre] = useState(clinicInfo?.nombre ?? "");
  const [telefono, setTelefono] = useState(clinicInfo?.telefono ?? "");
  const [direccion, setDireccion] = useState(clinicInfo?.direccion ?? "");
  const [apertura, setApertura] = useState(horario.apertura);
  const [comidaInicio, setComidaInicio] = useState(horario.comidaInicio);
  const [comidaFin, setComidaFin] = useState(horario.comidaFin);
  const [cierre, setCierre] = useState(horario.cierre);
  const [atiende, setAtiende] = useState<QuienAtiende>(miRol === "admin" || miRol === "odontologo" ? "yo" : "otra");
  const [titulo, setTitulo] = useState(clinicInfo?.administradorTitulo ?? "");
  const [miNombre, setMiNombre] = useState(clinicInfo?.administradorNombre ?? "");
  const [medicoElegido, setMedicoElegido] = useState<string>(medicos[0]?.id ?? "nuevo");
  const [medicoNuevo, setMedicoNuevo] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const errorHorario = validarHorarioGuia({ apertura, comidaInicio, comidaFin, cierre });
  const quienOk = atiende === "yo" ? miNombre.trim().length > 0 : medicoElegido !== "nuevo" || medicoNuevo.trim().length > 0;
  const puedeGuardar = nombre.trim().length > 0 && telefono.trim().length > 0 && !errorHorario && quienOk && !guardando;

  const guardar = async () => {
    if (!puedeGuardar || !clinicUid) {
      if (!clinicUid) setError("Tu sesión no tiene una clínica activa. Cierra sesión y vuelve a entrar.");
      return;
    }
    setGuardando(true);
    setError(null);
    try {
      // 1) El médico que atiende (la cita lo conserva). El id fijo del administrador converge con el alta automática
      //    de MO cuando todavía no hay médicos, así que nunca queda duplicado.
      const nombreMedico = atiende === "yo" ? miNombre.trim() : medicoElegido === "nuevo" ? medicoNuevo.trim() : "";
      let medicoId = atiende === "otra" && medicoElegido !== "nuevo" ? medicoElegido : "";
      if (!medicoId) {
        const yaEsta = medicos.find((m) => mismoNombre(m.nombre, nombreMedico));
        if (yaEsta) medicoId = yaEsta.id;
      }
      if (!medicoId) {
        medicoId = atiende === "yo" && medicos.length === 0 ? ID_MEDICO_ADMINISTRADOR : `medico_${Date.now().toString(36)}`;
        const nuevo: Recurso = {
          id: medicoId,
          nombre: nombreMedico,
          tipo: "medico",
          color: elegirColorDisponible(recursos.map((r) => r.color)),
        };
        await conLimite(setDoc(doc(db, `users/${clinicUid}/recursos`, medicoId), nuevo));
      }
      // 2) Datos del consultorio (mismo documento que Administración → Consultorio).
      await conLimite(
        setDoc(
          doc(db, "clinics", clinicUid),
          {
            nombre: nombre.trim(),
            telefono: telefono.trim(),
            direccion: direccion.trim(),
            ...(atiende === "yo" ? { administradorTitulo: titulo.trim(), administradorNombre: miNombre.trim() } : {}),
          },
          { merge: true },
        ),
      );
      // 3) Horario, ya confirmado (mismo documento que la agenda dibuja).
      await conLimite(
        setDoc(
          doc(db, `users/${clinicUid}/config/horario`),
          confirmarHorarioPuro({ apertura, comidaInicio, comidaFin, cierre, confirmado: false }, miUid, new Date().toISOString()),
        ),
      );
      onGuardado(medicoId);
    } catch (e) {
      console.error("No se pudo guardar el consultorio desde los primeros pasos", e);
      setError("No se pudo guardar. Revisa tu conexión e inténtalo de nuevo: tus datos siguen aquí y la tarea sigue pendiente.");
      setGuardando(false);
    }
  };

  return (
    <div className="flex flex-col gap-4 px-5 py-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className="mb-1 block text-xs font-medium text-ink/60">Nombre del consultorio</label>
          <input type="text" value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej. Sonríe Dental" className={inputClass} autoFocus />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-ink/60">Teléfono</label>
          <input type="text" value={telefono} onChange={(e) => setTelefono(e.target.value)} placeholder="10 dígitos" className={inputClass} />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-ink/60">Dirección (opcional)</label>
          <input type="text" value={direccion} onChange={(e) => setDireccion(e.target.value)} placeholder="Calle, número, colonia" className={inputClass} />
        </div>
      </div>

      <fieldset className="rounded-xl border border-edge/10 p-3">
        <legend className="px-1 text-xs font-semibold uppercase tracking-wide text-ink/40">Horario de atención</legend>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {(
            [
              ["Apertura", apertura, setApertura],
              ["Comida (de)", comidaInicio, setComidaInicio],
              ["Comida (a)", comidaFin, setComidaFin],
              ["Cierre", cierre, setCierre],
            ] as const
          ).map(([etiqueta, valor, cambiar]) => (
            <div key={etiqueta}>
              <label className="mb-1 block text-[11px] font-medium text-ink/60">{etiqueta}</label>
              <input type="time" value={valor} onChange={(e) => cambiar(e.target.value)} className={inputClass} />
            </div>
          ))}
        </div>
        {errorHorario && <p className="mt-2 text-xs text-danger">{errorHorario}</p>}
        <p className="mt-2 text-[11px] text-ink/40">Es el mismo horario con el que se dibuja la Agenda.</p>
      </fieldset>

      <fieldset className="rounded-xl border border-edge/10 p-3">
        <legend className="px-1 text-xs font-semibold uppercase tracking-wide text-ink/40">¿Quién atiende a los pacientes?</legend>
        <div className="flex flex-col gap-2 text-sm text-ink">
          <label className="flex items-center gap-2">
            <input type="radio" name="quien-atiende" checked={atiende === "yo"} onChange={() => setAtiende("yo")} />
            Yo atiendo
          </label>
          {atiende === "yo" && (
            <div className="grid grid-cols-1 gap-3 pl-6 sm:grid-cols-[8rem_1fr]">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-ink/60">Título</label>
                <input type="text" list="titulos-guia" value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="C.D." className={inputClass} />
                <datalist id="titulos-guia">
                  {TITULOS_SUGERIDOS.map((t) => (
                    <option key={t} value={t} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-ink/60">Tu nombre</label>
                <input type="text" value={miNombre} onChange={(e) => manejarCambioNombre(e, setMiNombre)} placeholder="Ej. Ricardo Salazar Fuentes" className={inputClass} />
              </div>
            </div>
          )}
          <label className="flex items-center gap-2">
            <input type="radio" name="quien-atiende" checked={atiende === "otra"} onChange={() => setAtiende("otra")} />
            Atiende otra persona
          </label>
          {atiende === "otra" && (
            <div className="flex flex-col gap-3 pl-6">
              <select value={medicoElegido} onChange={(e) => setMedicoElegido(e.target.value)} className={inputClass} aria-label="Médico que atiende">
                {medicos.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.nombre}
                  </option>
                ))}
                <option value="nuevo">+ Dar de alta a un médico</option>
              </select>
              {medicoElegido === "nuevo" && (
                <input type="text" value={medicoNuevo} onChange={(e) => manejarCambioNombre(e, setMedicoNuevo)} placeholder="Nombre del médico" className={inputClass} />
              )}
              <p className="text-[11px] text-ink/40">Su cédula, especialidad y firma los capturas después en Administración → Médicos y Recetas.</p>
            </div>
          )}
        </div>
      </fieldset>

      {error && (
        <p role="alert" className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-xs text-danger">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <button onClick={onVerTodo} className="text-xs text-ink/50 underline-offset-2 hover:text-ink hover:underline">
          Ver todos los datos del consultorio
        </button>
        <div className="flex gap-2">
          <button onClick={onCancelar} disabled={guardando} className="rounded-lg border border-edge/10 px-3 py-2 text-sm text-ink/70 hover:bg-surface disabled:opacity-40">
            Volver
          </button>
          <button
            onClick={guardar}
            disabled={!puedeGuardar}
            className="rounded-lg border border-accent/60 bg-accent/15 px-4 py-2 text-sm font-semibold text-accent hover:bg-accent/25 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {guardando ? "Guardando…" : "Guardar consultorio"}
          </button>
        </div>
      </div>
    </div>
  );
}
