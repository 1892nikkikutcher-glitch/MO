"use client";

import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { usePatientData } from "@/context/PatientDataContext";
import { textoDeError } from "@/lib/exigirConexion";
import { formatNombreConEdad, identidadDoctorDe, type MedicamentoRecetado, type Receta } from "@/lib/patientData";
import { calcularDosisPediatrica, type MedicamentoCatalogo } from "@/lib/medicamentos";
import { generarRecetaPdf } from "@/lib/generarRecetaPdf";
import { abrirVentanaPreviaWhatsapp, enviarPdfPorWhatsapp } from "@/lib/enviarPdfWhatsapp";
import AbrirWhatsAppPrompt from "@/components/AbrirWhatsAppPrompt";
import AvisoHover from "@/components/AvisoHover";
import AvisoNoCabeEnHoja from "@/components/AvisoNoCabeEnHoja";
import { slugify } from "@/lib/textoNombre";
import type { RecetaLogEntry } from "@/lib/recetasLog";
import { foliosIrregulares } from "@/lib/recetasFolios";
import { telefonoConsultorioDe } from "@/lib/telefonoConsultorio";
import { requisitosFaltantesReceta } from "@/lib/requisitosReceta";
import { coincideAlergia, condicionesSistemicasPositivas, esNegacionAlergia } from "@/lib/historiaClinica";

const plantillasRecomendaciones = [
  "Evitar alimentos duros o muy calientes durante las primeras 24 horas.",
  "Aplicar hielo local de forma intermitente las primeras 24 horas para reducir inflamación.",
  "Mantener buena higiene bucal; cepillado suave en la zona tratada.",
  "Acudir de inmediato en caso de sangrado abundante, fiebre o dolor que no cede con el analgésico.",
];

const inputClass =
  "w-full rounded-lg border border-edge/10 bg-field px-3 py-2 text-sm text-ink placeholder-ink/30 outline-none focus:border-accent/60";

const sexoOptions = ["", "F", "M"];

function calculateAge(birthDate: string) {
  if (!birthDate) return null;
  const today = new Date();
  const birth = new Date(`${birthDate}T00:00:00`);
  let age = today.getFullYear() - birth.getFullYear();
  const monthDiff = today.getMonth() - birth.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birth.getDate())) age--;
  return age;
}

function resaltarCoincidencia(texto: string, query: string) {
  const idx = texto.toLowerCase().indexOf(query.toLowerCase());
  if (idx === -1 || !query) return texto;
  return (
    <>
      {texto.slice(0, idx)}
      <strong>{texto.slice(idx, idx + query.length)}</strong>
      {texto.slice(idx + query.length)}
    </>
  );
}

function todayFormatted() {
  return new Date().toLocaleDateString("es-MX", { day: "2-digit", month: "2-digit", year: "numeric" });
}

function horaActualFormateada() {
  return new Date().toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" });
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

function fechaLargaDe(fecha: Date) {
  const texto = fecha.toLocaleDateString("es-MX", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

function fechaLargaHoy() {
  return fechaLargaDe(new Date());
}

/** "26/11/2026" (como se guarda en la receta) → "Jueves, 26 de noviembre de 2026"; si no se entiende, devuelve el texto tal cual. */
function fechaLargaDeTexto(fecha: string) {
  const m = fecha.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!m) return fecha;
  const d = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
  return Number.isNaN(d.getTime()) ? fecha : fechaLargaDe(d);
}

export default function Recetas() {
  const {
    patients,
    recursos,
    recetasPorPaciente,
    setRecetasPaciente,
    cargarDatosPaciente,
    irAExpediente,
    catalogoMedicamentos,
    perfilDoctor,
    consumirSiguienteFolioReceta,
    renumerarFoliosRecetas,
    cambiarMedicoReceta,
    clinicInfo,
    historiaClinicaPorPaciente,
    historiaClinicaTemplate,
    recetasLog,
    setRecetasLog,
  } = usePatientData();
  const medicos = recursos.filter((r) => r.tipo === "medico");
  /** Identidad que se imprime en la receta de `nombreMedico`. El teléfono es el de SU consultorio; si todavía no lo
   * capturó, se usa el del consultorio general (Administración → Consultorio) para que la receta nunca salga sin uno. */
  const identidadParaReceta = (nombreMedico: string) => {
    return { ...identidadDoctorDe(nombreMedico, recursos), telefono: telefonoConsultorioDe(nombreMedico, recursos, clinicInfo?.telefono) };
  };

  const [patientId, setPatientId] = useState("");
  const [busquedaPaciente, setBusquedaPaciente] = useState("");
  const [medico, setMedico] = useState(medicos[0]?.nombre ?? "");
  // Los médicos pueden llegar de Firestore después de montar la pantalla (recarga estando en Recetas):
  // el selector ya muestra al primero, así que el estado debe coincidir con lo que se ve.
  const primerMedico = medicos[0]?.nombre ?? "";
  useEffect(() => {
    if (!medico && primerMedico) setMedico(primerMedico);
  }, [medico, primerMedico]);
  const [sexo, setSexo] = useState("");
  const [peso, setPeso] = useState("");
  const [estatura, setEstatura] = useState("");
  const [temperatura, setTemperatura] = useState("");
  const [alergias, setAlergias] = useState("");
  const [diagnostico, setDiagnostico] = useState("");
  const [busquedaMedicamento, setBusquedaMedicamento] = useState("");
  const [medicamentoParaConfirmar, setMedicamentoParaConfirmar] = useState<MedicamentoCatalogo | null>(null);
  const [textoConfirmar, setTextoConfirmar] = useState("");
  const [medicamentosRecetados, setMedicamentosRecetados] = useState<MedicamentoRecetado[]>([]);
  const [notas, setNotas] = useState("");
  const [plantillaSeleccionada, setPlantillaSeleccionada] = useState("");
  const [guardado, setGuardado] = useState(false);
  const [folioActual, setFolioActual] = useState<string | null>(null);
  const [horaActual, setHoraActual] = useState<string | null>(null);
  // La receta en curso: su id, folio y hora se fijan al primer guardado (ver handleGuardar) y se sueltan al limpiar el formulario.
  const idRecetaRef = useRef<string | null>(null);
  const folioRecetaRef = useRef<string | null>(null);
  const horaRecetaRef = useRef<string | null>(null);
  const [enviandoWhatsApp, setEnviandoWhatsApp] = useState(false);
  const [waUrlPendiente, setWaUrlPendiente] = useState<string | null>(null);
  // "Ver receta" de la bitácora: se abre la pestaña en el clic (para que no la bloquee el navegador),
  // se cargan las recetas del paciente si hacía falta y, cuando están, se genera el PDF y se muestra.
  // `accion` distingue entre abrir el PDF en pantalla y mandarlo por WhatsApp.
  const [recetaPorAbrir, setRecetaPorAbrir] = useState<(Pick<RecetaLogEntry, "id" | "patientId" | "patientName" | "folio"> & { accion: "ver" | "whatsapp" }) | null>(null);
  const ventanaVerRef = useRef<Window | null>(null);
  const [busquedaBitacora, setBusquedaBitacora] = useState("");

  const patient = patients.find((p) => p.id === patientId) ?? null;
  const edad = patient ? calculateAge(patient.birthDate) : null;
  const alergiasHistoria = patientId ? historiaClinicaPorPaciente[patientId]?.alergias?.trim() ?? "" : "";
  const condicionesSistemicas = patientId
    ? condicionesSistemicasPositivas(
        historiaClinicaTemplate,
        historiaClinicaPorPaciente[patientId] ?? { porPregunta: {} }
      )
    : [];

  // Precarga el campo de alergias con lo capturado en la Historia Clínica del
  // paciente (llega de forma asíncrona desde Firestore) — solo si el campo
  // sigue vacío, para no pisar algo que el usuario ya haya escrito a mano.
  useEffect(() => {
    if (alergiasHistoria) setAlergias((prev) => prev || alergiasHistoria);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alergiasHistoria]);

  const coincidenciasMedicamento =
    busquedaMedicamento.trim().length > 0
      ? catalogoMedicamentos.filter((m) => m.nombre.toLowerCase().includes(busquedaMedicamento.trim().toLowerCase()))
      : [];

  const seleccionarPaciente = (id: string) => {
    const p = patients.find((pp) => pp.id === id);
    setPatientId(id);
    // La receta sale a nombre del médico responsable del paciente (si tiene uno asignado); el selector sigue editable.
    const responsable = p?.medicoResponsableId ? medicos.find((m) => m.id === p.medicoResponsableId)?.nombre : undefined;
    if (responsable) setMedico(responsable);
    setBusquedaPaciente(p ? formatNombreConEdad(p.name, p.birthDate) : "");
    setGuardado(false);
    if (id) cargarDatosPaciente(id);
  };

  const [cambiandoMedicoId, setCambiandoMedicoId] = useState<string | null>(null);
  /** Cambia el médico de una receta ya expedida: la cédula, firma, logo y teléfono del PDF salen del médico nuevo. */
  const cambiarMedico = async (entrada: { id: string; patientId: string; folio: string }, medicoNuevo: string) => {
    setCambiandoMedicoId(entrada.id);
    try {
      await cambiarMedicoReceta(entrada, medicoNuevo);
    } catch (e) {
      console.error("No se pudo cambiar el médico de la receta", e);
      alert(textoDeError(e, "No se pudo cambiar el médico de la receta. Revisa tu conexión e inténtalo de nuevo."));
    } finally {
      setCambiandoMedicoId(null);
    }
  };
  /** Selector del médico de una receta expedida (si el médico ya no existe en el catálogo, se conserva como opción). */
  const selectorMedico = (entrada: { id: string; patientId: string; folio: string; medico: string }) => (
    <select
      value={entrada.medico}
      disabled={cambiandoMedicoId === entrada.id || medicos.length === 0}
      onChange={(e) => cambiarMedico(entrada, e.target.value)}
      title="Cambia el médico: la receta mostrará su cédula, firma y teléfono"
      className="max-w-[11rem] rounded-lg border border-edge/10 bg-field px-2 py-1 text-xs text-ink outline-none focus:border-accent/60 disabled:opacity-50"
    >
      {!medicos.some((m) => m.nombre === entrada.medico) && <option value={entrada.medico}>{entrada.medico || "Sin médico"}</option>}
      {medicos.map((m) => (
        <option key={m.id} value={m.nombre}>
          {m.nombre}
        </option>
      ))}
    </select>
  );

  const cambiarPaciente = () => {
    setPatientId("");
    setBusquedaPaciente("");
    setGuardado(false);
  };

  const coincidenciasPaciente =
    !patientId && busquedaPaciente.trim().length > 0
      ? patients
          .filter((p) => p.name.toLowerCase().includes(busquedaPaciente.trim().toLowerCase()))
          .slice(0, 20)
      : [];

  const abrirConfirmarMedicamento = (m: MedicamentoCatalogo) => {
    setMedicamentoParaConfirmar(m);
    if (m.tipoPaciente === "adulto") {
      setTextoConfirmar(`${m.nombre}\n${[m.dosisFrecuencia, m.periodo].filter(Boolean).join(". ")}`);
    } else {
      const pesoNum = Number(peso);
      const resultado = calcularDosisPediatrica(m, pesoNum);
      setTextoConfirmar(resultado ? `${m.nombre}\n${resultado.texto}` : `${m.nombre}\nCaptura el peso del paciente para calcular la dosis.`);
    }
  };

  const abrirNuevoMedicamento = () => {
    const nombre = busquedaMedicamento.trim();
    if (!nombre) return;
    setMedicamentoParaConfirmar({ id: "nuevo", nombre, tipoPaciente: "adulto" });
    setTextoConfirmar(nombre);
  };

  const confirmarMedicamento = () => {
    if (!textoConfirmar.trim()) return;
    const [primeraLinea, ...resto] = textoConfirmar.split("\n");
    setMedicamentosRecetados((prev) => [
      ...prev,
      { id: `${Date.now()}`, nombre: primeraLinea.trim(), instrucciones: resto.join("\n").trim() },
    ]);
    setMedicamentoParaConfirmar(null);
    setTextoConfirmar("");
    setBusquedaMedicamento("");
  };

  const quitarMedicamento = (id: string) => {
    setMedicamentosRecetados((prev) => prev.filter((m) => m.id !== id));
  };

  const aplicarPlantilla = (texto: string) => {
    setPlantillaSeleccionada(texto);
    if (texto) setNotas((prev) => (prev.trim() ? `${prev.trim()}\n${texto}` : texto));
  };

  const puedeGuardar = Boolean(patientId) && medicamentosRecetados.length > 0;

  // Lo que el Reglamento de Insumos (arts. 29 y 30) pide en la receta y todavía falta; se avisa, no se bloquea.
  const requisitos = requisitosFaltantesReceta({
    cedulaProfesional: identidadParaReceta(medico).cedulaProfesional,
    domicilioConsultorio: perfilDoctor.direccionClinica,
    telefono: identidadParaReceta(medico).telefono,
    medicamentos: medicamentosRecetados,
  });

  const nuevaReceta = () => {
    setPatientId("");
    setBusquedaPaciente("");
    setSexo("");
    setPeso("");
    setEstatura("");
    setTemperatura("");
    setAlergias("");
    setDiagnostico("");
    setMedicamentosRecetados([]);
    setNotas("");
    setPlantillaSeleccionada("");
    setGuardado(false);
    setFolioActual(null);
    setHoraActual(null);
    idRecetaRef.current = null;
    folioRecetaRef.current = null;
    horaRecetaRef.current = null;
  };

  /** Guarda la receta y devuelve el folio y la hora con los que quedó. Guardar, Imprimir y Enviar la guardan cada vez que se
   * pulsan: la misma receta conserva su id (y su folio), así que se actualiza en lugar de sumar otra fila a la bitácora. */
  const handleGuardar = (): { folio: string; hora: string } | null => {
    if (!puedeGuardar) return null;
    // El folio y la hora viven también en refs: el estado todavía no se actualiza si se pulsa dos veces seguidas, y se
    // consumiría otro folio (o se crearía otra fila) por la misma receta.
    const folio = folioRecetaRef.current ?? folioActual ?? consumirSiguienteFolioReceta();
    const hora = horaActual ?? horaRecetaRef.current ?? horaActualFormateada();
    folioRecetaRef.current = folio;
    horaRecetaRef.current = hora;
    if (!folioActual) setFolioActual(folio);
    if (!horaActual) setHoraActual(hora);
    if (!idRecetaRef.current) idRecetaRef.current = `${Date.now()}`;
    const receta: Receta = {
      id: idRecetaRef.current,
      folio,
      fecha: todayFormatted(),
      hora,
      medico,
      edadTexto: edad !== null ? String(edad) : "",
      sexo,
      peso,
      estatura,
      temperatura,
      alergias,
      diagnostico,
      medicamentos: medicamentosRecetados,
      notas,
    };
    // Se reemplaza SOLO esta receta (por id). Antes se quitaban todas las del mismo folio: si dos dispositivos habían
    // entregado el mismo folio, guardar una borraba la otra.
    setRecetasPaciente(patientId, (prev) => [receta, ...prev.filter((r) => r.id !== receta.id)]);
    setGuardado(true);
    return { folio, hora };
  };

  const handleImprimir = () => {
    // flushSync: el folio y la hora se asignan al guardar y la hoja debe llevarlos ya puestos cuando se abre la impresión.
    flushSync(() => handleGuardar());
    if (patient) {
      const tituloOriginal = document.title;
      document.title = `Receta_${slugify(patient.name)}_${slugify(todayFormatted())}`;
      const restaurarTitulo = () => {
        document.title = tituloOriginal;
        window.removeEventListener("afterprint", restaurarTitulo);
      };
      window.addEventListener("afterprint", restaurarTitulo);
    }
    window.print();
  };

  const handleEnviarWhatsApp = async () => {
    if (!patient || enviandoWhatsApp) return;
    // Se abre la pestaña de inmediato, de forma síncrona dentro del clic, porque
    // window.open() después de esperar la generación del PDF pierde el gesto de
    // usuario y el navegador lo bloquea como pop-up. Se navega una vez listo el PDF.
    const ventanaWhatsApp = abrirVentanaPreviaWhatsapp();
    const guardada = handleGuardar();
    if (!guardada) {
      ventanaWhatsApp?.close();
      return;
    }
    const { folio, hora } = guardada;
    const nombreArchivo = `Receta_${slugify(patient.name)}_${slugify(todayFormatted())}.pdf`;
    const caption = `Receta médica — ${patient.name} · Folio ${folio} · ${todayFormatted()} ${hora}`;

    setEnviandoWhatsApp(true);
    try {
      const blob = await generarRecetaPdf({
        folio,
        fecha: todayFormatted(),
        hora,
        fechaLarga: fechaLargaHoy(),
        medico,
        pacienteNombre: patient.name,
        edadTexto: edad !== null ? String(edad) : "",
        sexo,
        estatura,
        temperatura,
        peso,
        diagnostico,
        alergias,
        medicamentos: medicamentosRecetados,
        notas,
        identidadDoctor: identidadParaReceta(medico),
        perfilDoctor,
      });
      const resultado = await enviarPdfPorWhatsapp({
        blob,
        nombreArchivo,
        telefono: patient.phone,
        caption,
        ventanaPrevia: ventanaWhatsApp,
      });
      if (resultado.requiereAbrirManualmente) setWaUrlPendiente(resultado.waUrl);
    } catch (err) {
      console.error("No se pudo generar el PDF de la receta", err);
      ventanaWhatsApp?.close();
      const motivo = err instanceof Error && err.message ? ` (${err.message})` : "";
      alert(`No se pudo generar el PDF de la receta${motivo}. La receta sí quedó guardada con el folio ${folio}; intenta de nuevo o usa Imprimir.`);
    } finally {
      setEnviandoWhatsApp(false);
    }
  };

  const [renumerando, setRenumerando] = useState(false);
  const irregulares = foliosIrregulares(recetasLog);
  const renumerarFolios = async () => {
    if (renumerando) return;
    const total = new Set(recetasLog.map((l) => `${l.patientId}:${l.folio}`)).size;
    const ok = window.confirm(
      `Se van a renumerar los folios de la bitácora del 1 al ${total}, en el orden en que se expidieron las recetas, sin repetir ninguno. ` +
        `Las filas repetidas (reintentos de envío de una misma receta) se juntan en una sola, y el siguiente folio será el ${total + 1}.\n\n` +
        `Ojo: las recetas que ya mandaste en PDF conservan el folio con el que salieron; solo cambia el que aparece aquí y en el expediente. ¿Continuar?`
    );
    if (!ok) return;
    setRenumerando(true);
    try {
      const r = await renumerarFoliosRecetas();
      alert(
        `Listo: ${r.total} receta${r.total === 1 ? "" : "s"} con folios del 1 al ${r.total}` +
          (r.repetidasFusionadas > 0 ? ` (${r.repetidasFusionadas} fila${r.repetidasFusionadas === 1 ? "" : "s"} repetida${r.repetidasFusionadas === 1 ? "" : "s"} juntada${r.repetidasFusionadas === 1 ? "" : "s"})` : "") +
          `. La próxima receta será la ${r.total + 1}.`
      );
    } catch (err) {
      console.error("No se pudieron renumerar los folios", err);
      alert(`No se pudieron renumerar los folios${err instanceof Error && err.message ? ` (${err.message})` : ""}. No se perdió nada; puedes intentarlo de nuevo.`);
    } finally {
      setRenumerando(false);
    }
  };

  const verReceta = (entrada: Pick<RecetaLogEntry, "id" | "patientId" | "patientName" | "folio">, accion: "ver" | "whatsapp" = "ver") => {
    if (recetaPorAbrir || enviandoWhatsApp) return;
    // Para "ver" se abre la pestaña dentro del toque; para WhatsApp en celular no hace falta (y dejaba un "about:blank" colgado).
    ventanaVerRef.current = accion === "whatsapp" ? abrirVentanaPreviaWhatsapp() : window.open("", "_blank");
    cargarDatosPaciente(entrada.patientId);
    setRecetaPorAbrir({ ...entrada, accion });
  };

  useEffect(() => {
    if (!recetaPorAbrir) return;
    const terminar = (mensaje?: string) => {
      ventanaVerRef.current?.close();
      ventanaVerRef.current = null;
      setRecetaPorAbrir(null);
      if (mensaje) alert(mensaje);
    };
    const lista = recetasPorPaciente[recetaPorAbrir.patientId];
    if (!lista) {
      const reloj = setTimeout(() => terminar("No se pudieron cargar las recetas de este paciente. Revisa tu conexión e intenta de nuevo."), 15000);
      return () => clearTimeout(reloj);
    }
    // Las filas repetidas de la bitácora (mismo folio) apuntan a la receta que quedó en el expediente.
    const receta = lista.find((r) => r.id === recetaPorAbrir.id) ?? lista.find((r) => r.folio === recetaPorAbrir.folio);
    if (!receta) {
      terminar(`La receta con folio ${recetaPorAbrir.folio} ya no está en el expediente del paciente, por eso no se puede abrir.`);
      return;
    }
    const ventana = ventanaVerRef.current;
    ventanaVerRef.current = null;
    const { accion, patientId: idPaciente, patientName: nombrePaciente } = recetaPorAbrir;
    if (accion === "whatsapp") setEnviandoWhatsApp(true);
    setRecetaPorAbrir(null);
    generarRecetaPdf({
      folio: receta.folio,
      fecha: receta.fecha,
      hora: receta.hora,
      fechaLarga: fechaLargaDeTexto(receta.fecha),
      medico: receta.medico,
      pacienteNombre: recetaPorAbrir.patientName,
      edadTexto: receta.edadTexto,
      sexo: receta.sexo,
      estatura: receta.estatura,
      temperatura: receta.temperatura,
      peso: receta.peso,
      diagnostico: receta.diagnostico,
      alergias: receta.alergias,
      medicamentos: receta.medicamentos,
      notas: receta.notas,
      identidadDoctor: identidadParaReceta(receta.medico),
      perfilDoctor,
    })
      .then(async (blob) => {
        if (accion === "whatsapp") {
          const telefono = patients.find((p) => p.id === idPaciente)?.phone;
          const resultado = await enviarPdfPorWhatsapp({
            blob,
            nombreArchivo: `Receta_${slugify(nombrePaciente)}_folio-${receta.folio}.pdf`,
            telefono,
            caption: `Receta médica — ${nombrePaciente} · Folio ${receta.folio} · ${receta.fecha} ${receta.hora}`,
            ventanaPrevia: ventana,
          });
          if (resultado.requiereAbrirManualmente) setWaUrlPendiente(resultado.waUrl);
          return;
        }
        const url = URL.createObjectURL(blob);
        if (ventana && !ventana.closed) {
          ventana.location.href = url;
        } else {
          // El navegador no dejó abrir la pestaña: se descarga el PDF.
          const enlace = document.createElement("a");
          enlace.href = url;
          enlace.download = `Receta_${slugify(nombrePaciente)}_folio-${receta.folio}.pdf`;
          enlace.click();
        }
        setTimeout(() => URL.revokeObjectURL(url), 120000);
      })
      .catch((err) => {
        ventana?.close();
        console.error("No se pudo abrir la receta", err);
        alert(`No se pudo generar el PDF de la receta${err instanceof Error && err.message ? ` (${err.message})` : ""}.`);
      })
      .finally(() => {
        if (accion === "whatsapp") setEnviandoWhatsApp(false);
      });
  }, [recetaPorAbrir, recetasPorPaciente, recursos, perfilDoctor, patients, clinicInfo]);

  const recetasPrevias = patientId ? recetasPorPaciente[patientId] ?? [] : [];

  const busquedaBitacoraTrim = busquedaBitacora.trim().toLowerCase();
  const bitacoraFiltrada = [...recetasLog]
    .sort((a, b) => b.creadoEn.localeCompare(a.creadoEn))
    .filter(
      (r) =>
        !busquedaBitacoraTrim ||
        r.patientName.toLowerCase().includes(busquedaBitacoraTrim) ||
        r.medicamentos.some((m) => m.toLowerCase().includes(busquedaBitacoraTrim)) ||
        r.folio.toLowerCase().includes(busquedaBitacoraTrim)
    );
  const esMedicamentoPediatrico = medicamentoParaConfirmar?.tipoPaciente === "pediatrico";

  return (
    <div className="space-y-6">
      <div className="space-y-4 rounded-2xl border border-edge/10 bg-surface p-6 print:hidden">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-ink/60">Médico</label>
            <select value={medico} onChange={(e) => setMedico(e.target.value)} className={inputClass}>
              {medicos.map((m) => (
                <option key={m.id} value={m.nombre}>
                  {m.nombre}
                </option>
              ))}
            </select>
          </div>
          <div className="relative">
            <label className="mb-1 block text-xs font-medium text-ink/60">Paciente</label>
            {patientId ? (
              <div className="flex items-center justify-between rounded-lg border border-success/30 bg-success/10 px-3 py-2 text-sm">
                <span className="text-ink">{busquedaPaciente}</span>
                <button
                  type="button"
                  onClick={cambiarPaciente}
                  className="text-xs font-semibold text-success hover:text-success"
                >
                  Cambiar
                </button>
              </div>
            ) : (
              <>
                <input
                  type="text"
                  value={busquedaPaciente}
                  onChange={(e) => setBusquedaPaciente(e.target.value)}
                  placeholder="Escribe el nombre completo del paciente..."
                  className={inputClass}
                />
                {coincidenciasPaciente.length > 0 && (
                  <div className="absolute z-20 mt-1 max-h-56 w-full overflow-y-auto rounded-lg border border-edge/10 bg-modal shadow-card">
                    {coincidenciasPaciente.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => seleccionarPaciente(p.id)}
                        className="block w-full border-b border-edge/5 px-3 py-2 text-left text-sm text-ink/80 last:border-0 hover:bg-surface"
                      >
                        {resaltarCoincidencia(formatNombreConEdad(p.name, p.birthDate), busquedaPaciente.trim())}
                      </button>
                    ))}
                  </div>
                )}
                {busquedaPaciente.trim().length > 0 && coincidenciasPaciente.length === 0 && (
                  <p className="mt-1.5 text-xs text-ink/40">
                    No se encontró ningún paciente con &quot;{busquedaPaciente.trim()}&quot;.
                  </p>
                )}
              </>
            )}
          </div>
        </div>

        {alergiasHistoria && !esNegacionAlergia(alergiasHistoria) && (
          <div className="flex items-start gap-3 rounded-2xl border border-danger bg-danger/15 p-4 text-sm text-danger">
            <span className="mt-0.5 text-lg">⚠️</span>
            <p>
              <span className="font-bold uppercase tracking-wide">Alergias: </span>
              {alergiasHistoria} — verifica antes de recetar.
            </p>
          </div>
        )}

        {condicionesSistemicas.length > 0 && (
          <div className="flex items-start gap-3 rounded-2xl border border-accent bg-accent/15 p-4 text-sm text-accent">
            <span className="mt-0.5 text-lg">⚕️</span>
            <div>
              <span className="font-bold uppercase tracking-wide">
                Diagnóstico sistémico / antecedentes relevantes:{" "}
              </span>
              {condicionesSistemicas
                .map((c) => (c.detalle === "Sí" ? c.etiqueta : `${c.etiqueta}: ${c.detalle}`))
                .join(" · ")}
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-4 sm:grid-cols-6">
          <div>
            <label className="mb-1 block text-xs font-medium text-ink/60">Sexo</label>
            <select value={sexo} onChange={(e) => setSexo(e.target.value)} className={inputClass}>
              {sexoOptions.map((s) => (
                <option key={s} value={s}>
                  {s || "—"}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-ink/60">Peso (Kg)</label>
            <input
              type="text"
              value={peso}
              onChange={(e) => setPeso(e.target.value)}
              placeholder="Ej. 18"
              className={inputClass}
              title="Se usa para calcular la dosis de medicamentos pediátricos"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-ink/60">Estatura (mts)</label>
            <input type="text" value={estatura} onChange={(e) => setEstatura(e.target.value)} className={inputClass} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-ink/60">Temperatura (°C)</label>
            <input type="text" value={temperatura} onChange={(e) => setTemperatura(e.target.value)} className={inputClass} />
          </div>
          <div className="col-span-2 sm:col-span-1">
            <label className="mb-1 block text-xs font-medium text-ink/60">Alergias</label>
            <textarea value={alergias} onChange={(e) => setAlergias(e.target.value)} rows={1} className={`${inputClass} resize-none`} />
          </div>
          <div className="col-span-2 sm:col-span-1">
            <label className="mb-1 block text-xs font-medium text-ink/60">Diagnóstico</label>
            <textarea value={diagnostico} onChange={(e) => setDiagnostico(e.target.value)} rows={1} className={`${inputClass} resize-none`} />
          </div>
        </div>

        <div className="relative">
          <label className="mb-1 block text-xs font-medium text-ink/60">Medicamento</label>
          <input
            type="text"
            value={busquedaMedicamento}
            onChange={(e) => setBusquedaMedicamento(e.target.value)}
            placeholder="Busca por nombre del medicamento..."
            className={inputClass}
          />
          {busquedaMedicamento.trim().length > 0 && (
            <div className="absolute z-20 mt-1 max-h-64 w-full overflow-y-auto rounded-lg border border-edge/10 bg-modal shadow-card">
              {coincidenciasMedicamento.map((m) => (
                <button
                  key={m.id}
                  onClick={() => abrirConfirmarMedicamento(m)}
                  className="flex w-full items-center justify-between border-b border-edge/5 px-3 py-2 text-left text-sm text-ink/80 last:border-0 hover:bg-surface"
                >
                  <span>{resaltarCoincidencia(m.nombre, busquedaMedicamento.trim())}</span>
                  {m.tipoPaciente === "pediatrico" && (
                    <span className="ml-2 shrink-0 rounded-full bg-info/10 px-2 py-0.5 text-[10px] font-semibold text-info">
                      Pediátrico
                    </span>
                  )}
                </button>
              ))}
              <button
                onClick={abrirNuevoMedicamento}
                className="block w-full px-3 py-2 text-left text-sm font-semibold text-accent hover:bg-surface"
              >
                + Nuevo medicamento
              </button>
            </div>
          )}
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-ink/60">Medicamentos recetados</label>
          {medicamentosRecetados.length === 0 ? (
            <div className="rounded-lg border border-dashed border-edge/15 p-4 text-center text-xs text-ink/40">
              Aún no has agregado medicamentos
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {medicamentosRecetados.map((m, i) => (
                <div key={m.id} className="rounded-lg border border-edge/10 p-3 text-sm">
                  <p className="font-medium text-ink">
                    {i + 1}. {m.nombre}
                  </p>
                  {m.instrucciones && <p className="mt-0.5 whitespace-pre-line text-accent">{m.instrucciones}</p>}
                  <button onClick={() => quitarMedicamento(m.id)} className="mt-1 text-xs font-semibold text-danger hover:text-danger">
                    Quitar
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-ink/60">Notas y/o recomendaciones</label>
            <textarea value={notas} onChange={(e) => setNotas(e.target.value)} rows={3} className={`${inputClass} resize-none`} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-ink/60">Plantillas recomendaciones</label>
            <select value={plantillaSeleccionada} onChange={(e) => aplicarPlantilla(e.target.value)} className={inputClass}>
              <option value="">:: Elija una plantilla ::</option>
              {plantillasRecomendaciones.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>
        </div>

        <AvisoNoCabeEnHoja mostrar={medicamentosRecetados.length > 5}>
          Tienes {medicamentosRecetados.length} medicamentos recetados — con instrucciones largas,
          la receta podría no caber en una sola hoja. Usa Imprimir y revisa la vista previa de tu
          navegador antes de entregarla.
        </AvisoNoCabeEnHoja>

        {medicamentosRecetados.length > 0 && (requisitos.obligatorios.length > 0 || requisitos.recomendados.length > 0) && (
          <div className="space-y-1 rounded-xl border border-warning/40 bg-warning/10 px-4 py-3 text-sm text-ink/80">
            {requisitos.obligatorios.length > 0 && (
              <p>
                <span className="font-semibold">Para cumplir con COFEPRIS (Reglamento de Insumos, arts. 29 y 30) falta:</span>{" "}
                {requisitos.obligatorios.join("; ")}.
              </p>
            )}
            {requisitos.recomendados.length > 0 && (
              <p className="text-ink/60">Recomendado: agrega {requisitos.recomendados.join("; ")}.</p>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          {!guardado && (
            <button
              onClick={handleGuardar}
              disabled={!puedeGuardar}
              className="rounded-lg border border-accent/60 bg-accent/15 px-4 py-2.5 text-sm font-semibold text-accent transition-opacity hover:bg-accent/25 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Guardar Receta
            </button>
          )}
          <button
            onClick={handleImprimir}
            disabled={!puedeGuardar}
            className="rounded-lg border border-edge/15 px-4 py-2.5 text-sm font-semibold text-ink/80 transition-colors hover:bg-app disabled:cursor-not-allowed disabled:opacity-40"
          >
            Imprimir
          </button>
          <button
            onClick={handleEnviarWhatsApp}
            disabled={!puedeGuardar || enviandoWhatsApp}
            className="rounded-lg border border-success/40 px-4 py-2.5 text-sm font-semibold text-success transition-colors hover:bg-success/10 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {enviandoWhatsApp ? "Generando PDF…" : "Enviar por WhatsApp"}
          </button>
          {patientId && (
            <button onClick={() => irAExpediente(patientId)} className="ml-auto text-sm font-medium text-ink/50 hover:text-ink">
              Ir a paciente →
            </button>
          )}
          {guardado && (
            <>
              <span className="text-sm text-success">Receta guardada · Folio {folioActual}</span>
              <button onClick={nuevaReceta} className="text-sm font-medium text-accent hover:text-accent">
                + Nueva receta
              </button>
            </>
          )}
        </div>
      </div>

      {patientId && recetasPrevias.length > 0 && (
        <div className="print:hidden">
          <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-ink/60">Recetas anteriores de {patient?.name}</h3>
          <div className="space-y-2">
            {recetasPrevias.map((r) => (
              <div key={r.id} className="flex items-start justify-between gap-3 rounded-xl border border-edge/10 bg-surface p-3 text-sm">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-ink/40">
                    <span>
                      Folio {r.folio} · {r.fecha} ·
                    </span>
                    {selectorMedico({ id: r.id, patientId, folio: r.folio, medico: r.medico })}
                  </div>
                  <button
                    onClick={() => verReceta({ id: r.id, patientId, patientName: patient?.name ?? "", folio: r.folio })}
                    disabled={recetaPorAbrir?.id === r.id}
                    title="Abrir la receta en PDF en una pestaña nueva"
                    className="mt-1 text-left text-ink/70 underline decoration-ink/20 underline-offset-2 transition-colors hover:text-accent hover:decoration-accent/50 disabled:opacity-50"
                  >
                    {recetaPorAbrir?.id === r.id && recetaPorAbrir.accion === "ver" ? "Abriendo…" : r.medicamentos.map((m) => m.nombre).join(", ") || "Ver receta"}
                  </button>
                </div>
                <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
                  <button
                    onClick={() => verReceta({ id: r.id, patientId, patientName: patient?.name ?? "", folio: r.folio }, "whatsapp")}
                    disabled={recetaPorAbrir?.id === r.id || enviandoWhatsApp}
                    title="Enviar esta receta en PDF por WhatsApp"
                    className="whitespace-nowrap rounded-full bg-[#25D366] px-3 py-1 text-xs font-semibold text-white transition-colors hover:bg-[#1ebe5a] disabled:opacity-50"
                  >
                    {recetaPorAbrir?.id === r.id && recetaPorAbrir.accion === "whatsapp" ? "Preparando…" : "Enviar por WhatsApp"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="space-y-4 print:hidden">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold uppercase tracking-wide text-ink/60">
              Recetas expedidas
            </h3>
            <p className="mt-1 text-xs text-ink/40">
              Bitácora de todas las recetas guardadas, para poder consultarlas después sin abrir
              cada expediente.
            </p>
          </div>
          <input
            type="text"
            value={busquedaBitacora}
            onChange={(e) => setBusquedaBitacora(e.target.value)}
            placeholder="Buscar por paciente, medicamento o folio..."
            className={`${inputClass} sm:w-72`}
          />
        </div>

        {irregulares && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-accent/30 bg-accent/5 px-4 py-3 text-sm">
            <p className="max-w-2xl text-ink/70">
              Los folios tienen números repetidos o saltos, o no empiezan en 1. Puedo dejarlos consecutivos (1, 2, 3…) en el orden en que se expidieron.
            </p>
            <button
              onClick={renumerarFolios}
              disabled={renumerando}
              className="whitespace-nowrap rounded-full border border-accent/40 px-4 py-1.5 text-xs font-semibold text-accent transition-colors hover:border-accent/80 hover:bg-accent/10 disabled:opacity-50"
            >
              {renumerando ? "Renumerando…" : "Renumerar folios"}
            </button>
          </div>
        )}

        {bitacoraFiltrada.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-edge/15 bg-surface p-10 text-center text-sm text-ink/40">
            {recetasLog.length === 0
              ? "Aún no se ha guardado ninguna receta."
              : "Ninguna receta coincide con esa búsqueda."}
          </div>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-edge/10 bg-surface">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-edge/10 text-xs uppercase tracking-wide text-ink/40">
                  <th className="px-6 py-3 font-medium">Fecha</th>
                  <th className="px-6 py-3 font-medium">Folio</th>
                  <th className="px-6 py-3 font-medium">Paciente</th>
                  <th className="px-6 py-3 font-medium">Médico</th>
                  <th className="px-6 py-3 font-medium">Medicamentos</th>
                  <th className="px-6 py-3 text-right font-medium">Acción</th>
                </tr>
              </thead>
              <tbody>
                {bitacoraFiltrada.map((r) => (
                  <tr key={r.id} className="border-b border-edge/5 last:border-0">
                    <td className="px-6 py-3 whitespace-nowrap text-ink/60">{r.fecha}</td>
                    <td className="px-6 py-3 text-ink/60">{r.folio}</td>
                    <td className="px-6 py-3">
                      <AvisoHover texto="Abrir expediente">
                        <button
                          onClick={() => irAExpediente(r.patientId)}
                          className="font-medium text-ink underline decoration-ink/20 underline-offset-2 hover:text-accent hover:decoration-accent/50"
                        >
                          {r.patientName}
                        </button>
                      </AvisoHover>
                    </td>
                    <td className="px-6 py-3 text-ink/60">{selectorMedico(r)}</td>
                    <td className="px-6 py-3 text-ink/70">
                      <AvisoHover texto="Abrir receta">
                        <button
                          onClick={() => verReceta(r)}
                          disabled={recetaPorAbrir?.id === r.id}
                          className="text-left underline decoration-ink/20 underline-offset-2 transition-colors hover:text-accent hover:decoration-accent/50 disabled:opacity-50"
                        >
                          {recetaPorAbrir?.id === r.id && recetaPorAbrir.accion === "ver" ? "Abriendo…" : r.medicamentos.join(", ") || "Ver receta"}
                        </button>
                      </AvisoHover>
                    </td>
                    <td className="px-6 py-3 text-right">
                      <div className="flex items-center justify-end gap-2">
                      <button
                        onClick={() => verReceta(r, "whatsapp")}
                        disabled={recetaPorAbrir?.id === r.id || enviandoWhatsApp}
                        title="Enviar esta receta en PDF por WhatsApp"
                        className="whitespace-nowrap rounded-full bg-[#25D366] px-3 py-1 text-xs font-semibold text-white transition-colors hover:bg-[#1ebe5a] disabled:opacity-50"
                      >
                        {recetaPorAbrir?.id === r.id && recetaPorAbrir.accion === "whatsapp" ? "Preparando…" : "Enviar por WhatsApp"}
                      </button>
                      <button
                        onClick={() => setRecetasLog((prev) => prev.filter((x) => x.id !== r.id))}
                        title="Quitar de esta bitácora (no borra la receta del expediente)"
                        className="ml-auto flex h-7 w-7 items-center justify-center rounded-full border border-danger/20 text-danger/50 transition-colors hover:border-danger/60 hover:text-danger"
                      >
                        <TrashIcon />
                      </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Receta imprimible — formato tipo COPRISEM */}
      {patient && medicamentosRecetados.length > 0 && (() => {
        const identidadDoctor = identidadParaReceta(medico);
        return (
        <div className="hidden flex-col border-4 border-black bg-white p-8 text-black print:flex">
          <div className="flex items-start justify-between">
            <div className="w-24 shrink-0 text-center">
              {identidadDoctor.logoEscuelaUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={identidadDoctor.logoEscuelaUrl} alt="" className="mx-auto h-20 w-20 object-contain" />
              )}
              {identidadDoctor.escuelaEgreso && (
                <p className="mt-1 text-[9px] font-semibold leading-tight">{identidadDoctor.escuelaEgreso}</p>
              )}
            </div>
            <div className="flex-1 text-center">
              <p className="text-xl font-bold">{medico}</p>
              {identidadDoctor.cedulaProfesional && <p className="text-sm">Ced. Prof. {identidadDoctor.cedulaProfesional}</p>}
              {identidadDoctor.especialidad && <p className="text-sm">{identidadDoctor.especialidad}</p>}
            </div>
            <div className="w-24 shrink-0 text-right text-xs">
              {perfilDoctor.logoClinicaUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={perfilDoctor.logoClinicaUrl} alt="" className="ml-auto h-16 w-16 object-contain" />
              )}
              <p className="mt-1 font-semibold text-accent">Folio: {folioActual}</p>
              <p className="mt-1 font-semibold">{fechaLargaHoy()}</p>
              {horaActual && <p className="text-gray-600">{horaActual} hrs</p>}
            </div>
          </div>

          <p className="mt-6 text-sm">
            <span className="font-semibold">Nombre del paciente:</span> {patient.name}{" "}
            <span className="font-semibold">Edad:</span> {edad ?? "—"}{" "}
            <span className="font-semibold">Sexo:</span> {sexo || "—"}{" "}
            <span className="font-semibold">Talla:</span> {estatura || "—"}{" "}
            <span className="font-semibold">Temperatura:</span> {temperatura || "—"}{" "}
            <span className="font-semibold">Peso:</span> {peso || "—"}
          </p>
          {diagnostico && <p className="text-sm">Diagnóstico: {diagnostico}</p>}
          {alergias && <p className="text-sm">Alergias: {alergias}</p>}

          <p className="mt-4 text-base font-semibold">Rx.</p>
          <div className="mt-2 space-y-3 text-sm">
            {medicamentosRecetados.map((m, i) => (
              <div key={m.id}>
                <p className="font-semibold">
                  {i + 1}-{m.nombre}
                </p>
                {m.instrucciones && <p className="whitespace-pre-line">{m.instrucciones}</p>}
              </div>
            ))}
          </div>
          {notas && <p className="mt-4 whitespace-pre-line text-sm">{notas}</p>}

          {/* Anula el espacio en blanco que quede antes del pie de firma —
              evita que alguien anexe a mano un medicamento no recetado ahí. */}
          <div
            className="my-4 min-h-[10mm] flex-1"
            style={{
              backgroundImage:
                "linear-gradient(to bottom right, transparent calc(50% - 0.5px), #bbb calc(50%), transparent calc(50% + 0.5px)), linear-gradient(to top right, transparent calc(50% - 0.5px), #bbb calc(50%), transparent calc(50% + 0.5px))",
            }}
          />

          <div className="flex items-end justify-between">
            {perfilDoctor.textoValidezReceta && (
              <p className="text-sm underline">{perfilDoctor.textoValidezReceta}</p>
            )}
            <div className="text-center text-xs">
              {identidadDoctor.firmaDigitalUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={identidadDoctor.firmaDigitalUrl} alt="" className="mx-auto h-10 object-contain" />
              )}
              <div className="mb-1 w-40 border-b border-black" />
              Firma médico
            </div>
          </div>

          {(perfilDoctor.direccionClinica || identidadDoctor.telefono) && (
            <div className="mt-8 text-center text-xs">
              {perfilDoctor.direccionClinica && <p>{perfilDoctor.direccionClinica}</p>}
              {identidadDoctor.telefono && <p>Tel. {identidadDoctor.telefono}</p>}
            </div>
          )}
        </div>
        );
      })()}

      {medicamentoParaConfirmar && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 print:hidden">
          <div className="w-full max-w-md rounded-2xl border border-edge/10 bg-modal p-6">
            <h3 className="text-base font-semibold text-ink">Medicamento para recetar</h3>
            {(() => {
              const conflicto = coincideAlergia(alergias, medicamentoParaConfirmar.nombre);
              if (conflicto.length === 0) return null;
              return (
                <p className="mt-2 flex items-start gap-2 rounded-lg border border-danger bg-danger/20 px-3 py-2 text-xs font-semibold text-danger">
                  <span>⚠️</span>
                  <span>
                    ¡Cuidado! El paciente es alérgico a &quot;{conflicto.join(", ")}&quot; y este
                    medicamento coincide. Verifica antes de recetar.
                  </span>
                </p>
              );
            })()}
            {esMedicamentoPediatrico && (
              <p className="mt-2 rounded-lg bg-info/10 px-3 py-2 text-xs text-info">
                Dosis calculada con el peso capturado ({peso || "sin capturar"} kg). Verifica siempre antes de
                recetar — es una referencia, no sustituye tu criterio clínico.
              </p>
            )}
            <label className="mb-1 mt-4 block text-xs font-medium text-ink/60">Medicamento</label>
            <textarea
              value={textoConfirmar}
              onChange={(e) => setTextoConfirmar(e.target.value)}
              rows={4}
              className={`${inputClass} resize-none`}
            />
            <div className="mt-4 flex justify-end gap-3">
              <button
                onClick={() => setMedicamentoParaConfirmar(null)}
                className="rounded-lg border border-edge/15 px-4 py-2 text-sm font-semibold text-ink/80 hover:bg-surface"
              >
                Cancelar
              </button>
              <button
                onClick={confirmarMedicamento}
                className="rounded-lg border border-accent/60 bg-accent/15 px-4 py-2 text-sm font-semibold text-accent hover:bg-accent/25"
              >
                Recetar medicamento
              </button>
            </div>
          </div>
        </div>
      )}

      {waUrlPendiente && (
        <AbrirWhatsAppPrompt waUrl={waUrlPendiente} onCerrar={() => setWaUrlPendiente(null)} />
      )}
    </div>
  );
}
