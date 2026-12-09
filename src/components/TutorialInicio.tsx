"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePatientData } from "@/context/PatientDataContext";
import ConsultorioGuia from "@/components/ConsultorioGuia";
import { hayOtroAdministrador } from "@/lib/permisosRol";
import GlobalNuevoPaciente from "@/components/GlobalNuevoPaciente";
import {
  accionesOpcionalesParaRol,
  claveTutorial,
  leerEstadoTutorial,
  proximaTarea,
  seleccionParaCita,
  tareasCompletadas,
  tareasParaRol,
  textoContador,
  type DatosTutorial,
  type DestinoTutorial,
  type EstadoTutorial,
  type IdTarea,
} from "@/lib/tutorialInicio";

/** Evento para volver a abrir la guía desde cualquier parte (ej. el botón de Ayuda). */
export const EVENTO_ABRIR_TUTORIAL = "mo:abrir-tutorial";

/** Cuánto se espera a que lleguen los datos de la clínica antes de decidir si la guía sale sola:
 * quien ya tiene pacientes o citas no es nuevo y no necesita que se le enseñe lo básico. */
const ESPERA_DATOS_MS = 2500;

function leer(uid: string): EstadoTutorial {
  try {
    return leerEstadoTutorial(localStorage.getItem(claveTutorial(uid)));
  } catch {
    return leerEstadoTutorial(null);
  }
}

function guardar(uid: string, cambios: Partial<EstadoTutorial>) {
  try {
    localStorage.setItem(claveTutorial(uid), JSON.stringify({ ...leer(uid), ...cambios }));
  } catch {
    // Sin almacenamiento: la guía funciona igual, solo no recuerda el avance.
  }
}

type Vista = "lista" | "consultorio" | "paciente";

/** «Primeros pasos en MO»: tres tareas que llevan hasta la primera cita (consultorio, primer paciente, primera cita) y,
 * después, acciones opcionales. El progreso sale de los datos guardados de la clínica activa, no de haber pasado una
 * pantalla. Sale sola una vez, después del aviso de confidencialidad, a quien entra por primera vez; después se abre
 * desde Ayuda y se puede cerrar y retomar. */
export default function TutorialInicio({
  uid,
  avisoListo,
  onIr,
}: {
  uid: string;
  avisoListo: boolean;
  onIr: (destino: DestinoTutorial) => void;
}) {
  const {
    clinicInfo,
    recursos,
    patients,
    citas,
    presupuestosPorPaciente,
    pagosPorPaciente,
    miRol,
    colaboradoresActivos,
    pendingInvite,
    sugerirNuevaCita,
    abrirNuevaCitaDesdeInicio,
  } = usePatientData();
  const [abierto, setAbierto] = useState(false);
  const [vista, setVista] = useState<Vista>("lista");
  // La guía se oculta mientras se agenda la cita en la Agenda; al guardarla vuelve a mostrarse con las tres tareas listas.
  const esperandoCita = useRef(false);

  const tareas = useMemo(() => tareasParaRol(miRol), [miRol]);
  const opcionales = useMemo(() => accionesOpcionalesParaRol(miRol), [miRol]);

  const datos: DatosTutorial = useMemo(
    () => ({
      consultorioCapturado: !!(clinicInfo?.nombre?.trim() && (clinicInfo.telefono?.trim() || clinicInfo.direccion?.trim())),
      hayPacientes: patients.length > 0,
      hayCitas: citas.length > 0,
      hayPresupuestos: Object.values(presupuestosPorPaciente).some((l) => l.length > 0),
      hayPagos: Object.values(pagosPorPaciente).some((l) => l.length > 0),
      hayOtroAdmin: hayOtroAdministrador(colaboradoresActivos, uid),
    }),
    [clinicInfo, patients, citas, presupuestosPorPaciente, pagosPorPaciente, colaboradoresActivos, uid],
  );
  const yaTieneActividad = datos.hayPacientes || datos.hayCitas;

  const abrir = useCallback(() => {
    setVista("lista");
    setAbierto(true);
  }, []);

  // Sale solo, una vez: después del aviso, sin invitación pendiente y solo si la clínica todavía está vacía.
  useEffect(() => {
    if (!avisoListo || pendingInvite || !miRol) return;
    if (leer(uid).visto) return;
    const t = setTimeout(() => {
      if (yaTieneActividad) {
        guardar(uid, { visto: true });
        return;
      }
      abrir();
    }, ESPERA_DATOS_MS);
    return () => clearTimeout(t);
  }, [avisoListo, pendingInvite, miRol, uid, yaTieneActividad, abrir]);

  useEffect(() => {
    window.addEventListener(EVENTO_ABRIR_TUTORIAL, abrir);
    return () => window.removeEventListener(EVENTO_ABRIR_TUTORIAL, abrir);
  }, [abrir]);

  // La cita se guardó: la guía vuelve con las tres tareas hechas.
  useEffect(() => {
    if (esperandoCita.current && datos.hayCitas) {
      esperandoCita.current = false;
      abrir();
    }
  }, [datos.hayCitas, abrir]);

  const cerrar = useCallback(() => {
    guardar(uid, { visto: true });
    setAbierto(false);
    setVista("lista");
  }, [uid]);

  useEffect(() => {
    if (!abierto || vista !== "lista") return;
    function alTeclear(e: KeyboardEvent) {
      if (e.key === "Escape") cerrar();
    }
    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  }, [abierto, vista, cerrar]);

  if (!abierto || tareas.length === 0) return null;

  // ---- Formularios de las tareas (cada uno reutiliza el alta o la pantalla que ya existe) ----

  if (vista === "paciente") {
    return (
      <GlobalNuevoPaciente
        onClose={() => setVista("lista")}
        descripcion="Con su nombre y celular basta por ahora: el expediente completo lo llenas después. Al guardar sigues con su primera cita."
        etiquetaGuardar="Guardar paciente"
        alGuardar={(patientId) => {
          guardar(uid, { pacienteId: patientId });
          setVista("lista");
        }}
      />
    );
  }

  const hechas = tareasCompletadas(datos, tareas);
  const siguiente = proximaTarea(datos, tareas);
  const completa = siguiente === null;

  const iniciarCita = () => {
    const medicos = recursos.filter((r) => r.tipo === "medico");
    const { pacienteId, recursoId } = seleccionParaCita(leer(uid), patients, medicos);
    esperandoCita.current = true;
    setAbierto(false);
    if (pacienteId) sugerirNuevaCita(pacienteId, "Consulta de valoración", undefined, recursoId ?? undefined);
    else abrirNuevaCitaDesdeInicio();
  };

  const accionDe = (id: IdTarea) => () => {
    if (id === "consultorio") setVista("consultorio");
    else if (id === "paciente") setVista("paciente");
    else iniciarCita();
  };

  return (
    <div
      className="fixed inset-0 z-[75] flex items-end justify-center bg-black/70 p-3 sm:items-center sm:p-4 print:hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Primeros pasos en MO"
    >
      <div className="flex max-h-[92vh] w-full max-w-lg flex-col rounded-2xl border border-edge/10 bg-modal-solid shadow-2xl">
        <div className="flex items-start justify-between gap-3 px-5 pt-5">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-accent">Primeros pasos en MO</p>
            <p className="mt-0.5 text-xs text-ink/50" aria-live="polite">
              {vista === "consultorio" ? "Configura tu consultorio" : textoContador(hechas, tareas.length)}
            </p>
          </div>
          <button
            onClick={vista === "consultorio" ? () => setVista("lista") : cerrar}
            aria-label={vista === "consultorio" ? "Volver a las tareas" : "Cerrar primeros pasos"}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-ink/50 hover:bg-surface hover:text-ink"
          >
            ✕
          </button>
        </div>

        {vista === "consultorio" ? (
          <div className="overflow-y-auto">
            <ConsultorioGuia
              onGuardado={(medicoId) => {
                guardar(uid, { medicoId });
                setVista("lista");
              }}
              onCancelar={() => setVista("lista")}
              onVerTodo={() => {
                setAbierto(false);
                setVista("lista");
                onIr({ tipo: "pagina", pagina: "administracion-consultorio" });
              }}
            />
          </div>
        ) : (
          <>
            <div className="mt-3 flex gap-1 px-5" aria-hidden>
              {tareas.map((t) => (
                <span key={t.id} className={`h-1 flex-1 rounded-full ${t.hecha(datos) ? "bg-success/70" : "bg-ink/15"}`} />
              ))}
            </div>

            <div className="overflow-y-auto px-5 py-4">
              {completa && (
                <p className="mb-3 rounded-lg bg-success/10 px-3 py-2 text-sm font-medium text-success">
                  ¡Listo! Ya tienes tu primera cita. Lo siguiente es opcional.
                </p>
              )}

              <ol className="space-y-2">
                {tareas.map((t, i) => {
                  const hecha = t.hecha(datos);
                  const esSiguiente = siguiente?.id === t.id;
                  const bloqueada = t.id === "cita" && !hecha && !datos.hayPacientes;
                  return (
                    <li
                      key={t.id}
                      className={`rounded-xl border p-3 ${esSiguiente ? "border-accent/50 bg-accent/5" : "border-edge/10"}`}
                    >
                      <div className="flex items-start gap-3">
                        <span
                          className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                            hecha ? "bg-success/20 text-success" : "bg-accent/15 text-accent"
                          }`}
                          aria-label={hecha ? "Hecha" : `Pendiente, tarea ${i + 1}`}
                        >
                          {hecha ? "✓" : i + 1}
                        </span>
                        <div className="min-w-0 flex-1">
                          <h3 className="text-sm font-semibold text-ink">{t.titulo}</h3>
                          {!hecha && <p className="mt-0.5 text-xs text-ink/60">{t.descripcion}</p>}
                          {hecha && <p className="mt-0.5 text-xs text-success">Listo</p>}
                          {!hecha && (
                            <button
                              onClick={accionDe(t.id)}
                              disabled={bloqueada}
                              className={`mt-2 w-full rounded-lg border py-2 text-sm font-semibold transition-opacity disabled:cursor-not-allowed disabled:opacity-40 ${
                                esSiguiente
                                  ? "border-accent/60 bg-accent/15 text-accent hover:bg-accent/25"
                                  : "border-edge/15 text-ink/70 hover:bg-surface"
                              }`}
                            >
                              {t.etiqueta} →
                            </button>
                          )}
                          {bloqueada && <p className="mt-1 text-[11px] text-ink/40">Primero registra a tu paciente.</p>}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ol>

              {completa && opcionales.length > 0 && (
                <div className="mt-5">
                  <h4 className="text-xs font-semibold uppercase tracking-wide text-ink/40">Para seguir, cuando quieras</h4>
                  <ul className="mt-2 space-y-2">
                    {opcionales.map((a) => {
                      const hecha = a.hecha?.(datos) ?? false;
                      return (
                        <li key={a.id} className="flex items-center justify-between gap-3 rounded-lg border border-edge/10 px-3 py-2">
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-ink">
                              {hecha && <span className="mr-1 text-success">✓</span>}
                              {a.titulo}
                            </p>
                            <p className="text-[11px] text-ink/50">{a.descripcion}</p>
                          </div>
                          <button
                            onClick={() => {
                              cerrar();
                              onIr(a.destino);
                            }}
                            className="shrink-0 rounded-md border border-edge/15 px-2.5 py-1.5 text-xs font-semibold text-ink/70 hover:bg-surface"
                          >
                            {a.etiqueta}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}

              <p className="mt-4 text-center text-[11px] text-ink/40">
                Para volver a esta guía usa el botón de ayuda (?) y elige «Primeros pasos».
              </p>
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-edge/10 px-5 py-3">
              <button onClick={cerrar} className="text-xs text-ink/50 underline-offset-2 hover:text-ink hover:underline">
                {completa ? "Cerrar" : "Ahora no"}
              </button>
              {completa && (
                <button
                  onClick={cerrar}
                  className="rounded-lg border border-accent/60 bg-accent/15 px-4 py-2 text-sm font-semibold text-accent hover:bg-accent/25"
                >
                  Terminar
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
