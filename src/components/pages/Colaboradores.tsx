"use client";

import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { enlaceDeUnion, formatearCodigoUnion } from "@/lib/unionClinica";
import { usePatientData } from "@/context/PatientDataContext";
import type { RolClinica, Recurso } from "@/lib/patientData";
import { describirRegistroAcceso, etiquetaAccionAcceso, fechaDeRegistroAcceso } from "@/lib/bitacoraAcceso";
import { descripcionRolClinica, etiquetaRolClinica, hayOtroAdministrador } from "@/lib/permisosRol";
import { manejarCambioNombre } from "@/lib/textoNombre";
import { ETIQUETAS_DISPOSITIVO, type NombresDeDispositivos } from "@/lib/dispositivo";
import ConfirmarEliminar from "@/components/ConfirmarEliminar";
import { textoDeError } from "@/lib/exigirConexion";
import { useEstadoConexion } from "@/lib/useEstadoConexion";

const inputClass =
  "w-full rounded-lg border border-edge/10 bg-field px-3 py-2 text-sm text-ink placeholder-ink/30 outline-none focus:border-accent/60";

function WhatsAppIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
      <path
        d="M3 21l1.4-4.2A8.5 8.5 0 1 1 8.3 20.5L3 21ZM8.5 8.3c.2-.5.4-.5.6-.5h.5c.2 0 .4 0 .5.3.2.4.6 1.4.7 1.5.1.1.1.3 0 .4-.1.2-.2.3-.3.4-.2.2-.3.3-.1.6.7 1.1 1.4 1.7 2.5 2.3.2.1.3.1.4-.1.2-.2.5-.6.7-.8.1-.2.3-.2.5-.1.5.2 1.3.6 1.5.7.2.1.3.1.4.3.1.2.1.9-.2 1.4-.3.5-1.1.9-1.6 1-.5 0-1.1.1-3.4-.9-2.4-1.1-3.9-3.5-4.1-3.7-.1-.2-1-1.3-1-2.5s.6-1.7.8-2Z"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Mensaje con las instrucciones para que el invitado se registre con el
 * correo exacto de la invitación y la acepte — pensado para reenviar la
 * invitación por WhatsApp cuando el correo se pierde entre spam/promociones. */
function buildMensajeInvitacion(nombre: string, nombreClinica: string, email: string): string {
  const origen = typeof window !== "undefined" ? window.location.origin : "";
  return `Hola ${nombre}, te invité a colaborar conmigo en MO (nuestra plataforma de gestión odontológica) en "${nombreClinica || "mi clínica"}".

Para entrar:
1. Ve a ${origen}
2. Regístrate (o inicia sesión si ya tienes cuenta) con este correo exacto: ${email}
3. En cuanto entres, verás la invitación para unirte — solo acéptala.

Cualquier duda, aquí te ayudo.`;
}

function WhatsappCell({ valor, onGuardar }: { valor: string; onGuardar: (valor: string) => void }) {
  const [texto, setTexto] = useState(valor);

  return (
    <input
      type="text"
      value={texto}
      onChange={(e) => setTexto(e.target.value)}
      onBlur={() => {
        if (texto.trim() !== valor) onGuardar(texto.trim());
      }}
      placeholder="Sin registrar"
      className="w-36 rounded-md border border-edge/10 bg-field px-2 py-1 text-xs text-ink placeholder-ink/30 outline-none focus:border-accent/60"
    />
  );
}

function NombreCell({ valor, onGuardar }: { valor: string; onGuardar: (valor: string) => void }) {
  const [texto, setTexto] = useState(valor);

  return (
    <input
      type="text"
      value={texto}
      onChange={(e) => manejarCambioNombre(e, setTexto)}
      onBlur={() => {
        const limpio = texto.trim();
        if (limpio && limpio !== valor) onGuardar(limpio);
      }}
      placeholder="Nombre completo"
      className="w-36 rounded-md border border-edge/10 bg-field px-2 py-1 text-xs text-ink placeholder-ink/30 outline-none focus:border-accent/60"
    />
  );
}

/** Igual que WhatsappCell pero solo dispara onGuardar con un correo que al
 * menos "parece" correo — una invitación sin correo no puede detectarse
 * sola al iniciar sesión, así que vale la pena evitar guardar algo a medias
 * (ej. un nombre a medio escribir) que dé la falsa impresión de que ya
 * quedó completa. */
function CorreoCell({ valor, onGuardar }: { valor: string; onGuardar: (valor: string) => void }) {
  const [texto, setTexto] = useState(valor);

  return (
    <input
      type="email"
      value={texto}
      onChange={(e) => setTexto(e.target.value)}
      onBlur={() => {
        const limpio = texto.trim();
        if (limpio && limpio !== valor && limpio.includes("@")) onGuardar(limpio);
      }}
      placeholder="Agregar correo…"
      className="w-44 rounded-md border border-accent/40 bg-field px-2 py-1 text-xs text-ink placeholder-ink/30 outline-none focus:border-accent/60"
    />
  );
}

/** Multi-selección compacta de a cuáles recursos (médicos/unidades) puede
 * ver este colaborador en la Agenda — "Ver todos" (sin restricción, por
 * default) o una lista específica, ej. solo la unidad "Almoloya". */
function RecursosVisiblesCell({
  recursos,
  seleccionados,
  onGuardar,
}: {
  recursos: Recurso[];
  seleccionados: string[] | undefined;
  onGuardar: (ids: string[] | null) => void;
}) {
  const restringido = (seleccionados?.length ?? 0) > 0;

  return (
    <details className="relative">
      <summary className="w-40 cursor-pointer list-none rounded-md border border-edge/10 bg-field px-2 py-1 text-xs text-ink outline-none hover:border-accent/40">
        {restringido ? `${seleccionados!.length} calendario(s)` : "Todos los calendarios"}
      </summary>
      <div className="absolute z-10 mt-1 w-56 space-y-1.5 rounded-lg border border-edge/10 bg-modal p-3 shadow-lg">
        <label className="flex items-center gap-2 border-b border-edge/10 pb-1.5 text-xs font-semibold text-ink">
          <input type="checkbox" checked={!restringido} onChange={() => onGuardar(null)} />
          Ver todos los calendarios
        </label>
        <div className="max-h-40 space-y-1 overflow-y-auto">
          {recursos.map((r) => {
            const marcado = seleccionados?.includes(r.id) ?? false;
            return (
              <label key={r.id} className="flex items-center gap-2 text-xs text-ink/80">
                <input
                  type="checkbox"
                  checked={marcado}
                  onChange={() => {
                    const actuales = seleccionados ?? [];
                    const siguientes = marcado ? actuales.filter((id) => id !== r.id) : [...actuales, r.id];
                    onGuardar(siguientes);
                  }}
                />
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: r.color }} />
                {r.nombre}
              </label>
            );
          })}
        </div>
      </div>
    </details>
  );
}

/** Casos (pacientes) que puede ver un especialista externo. Quitar uno le corta el acceso a ese expediente al instante. */
function CasosAsignadosCell({
  pacientes,
  asignados,
  onGuardar,
}: {
  pacientes: { id: string; name: string }[];
  asignados: string[] | undefined;
  onGuardar: (ids: string[]) => void;
}) {
  const [busqueda, setBusqueda] = useState("");
  const actuales = asignados ?? [];
  const filtrados = pacientes
    .filter((p) => p.name.toLowerCase().includes(busqueda.trim().toLowerCase()))
    .slice(0, 60);

  return (
    <details className="relative">
      <summary className="w-44 cursor-pointer list-none rounded-md border border-edge/10 bg-field px-2 py-1 text-xs text-ink outline-none hover:border-accent/40">
        {actuales.length === 0 ? "Sin casos asignados" : `${actuales.length} ${actuales.length === 1 ? "caso" : "casos"}`}
      </summary>
      <div className="absolute z-10 mt-1 w-64 space-y-2 rounded-lg border border-edge/10 bg-modal p-3 shadow-lg">
        <input
          type="text"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          placeholder="Buscar paciente"
          className="w-full rounded-md border border-edge/10 bg-field px-2 py-1 text-xs text-ink placeholder-ink/30 outline-none focus:border-accent/60"
        />
        <div className="max-h-48 space-y-1 overflow-y-auto">
          {filtrados.length === 0 && <p className="text-xs text-ink/40">Sin resultados</p>}
          {filtrados.map((p) => {
            const marcado = actuales.includes(p.id);
            return (
              <label key={p.id} className="flex items-center gap-2 text-xs text-ink/80">
                <input
                  type="checkbox"
                  checked={marcado}
                  onChange={() => onGuardar(marcado ? actuales.filter((id) => id !== p.id) : [...actuales, p.id])}
                />
                {p.name}
              </label>
            );
          })}
        </div>
        <p className="text-[11px] text-ink/40">Solo verá el expediente clínico y las fotografías de estos casos.</p>
      </div>
    </details>
  );
}

/** Permisos extra de recepción, cirujano dentista o colaborador. El administrador siempre tiene todo. */
function PermisosCell({
  permisoCobros,
  permisoClinico,
  onCambiar,
}: {
  permisoCobros: boolean;
  permisoClinico: boolean;
  onCambiar: (cambios: { permisoCobros?: boolean; permisoClinico?: boolean }) => void;
}) {
  return (
    <div className="space-y-1">
      <label className="flex items-center gap-2 text-xs text-ink/80">
        <input type="checkbox" checked={permisoCobros} onChange={(e) => onCambiar({ permisoCobros: e.target.checked })} />
        Registra cobros
      </label>
      <label className="flex items-center gap-2 text-xs text-ink/80">
        <input type="checkbox" checked={permisoClinico} onChange={(e) => onCambiar({ permisoClinico: e.target.checked })} />
        Ve lo clínico
      </label>
    </div>
  );
}

export default function Colaboradores() {
  const sinConexion = !useEstadoConexion().enLinea;
  const {
    miRol,
    patients,
    asignarCasosColaborador,
    actualizarPermisosColaborador,
    clinicInfo,
    setClinicInfo,
    colaboradoresActivos,
    colaboradoresInactivos,
    solicitudesUnion,
    bitacoraAcceso,
    esDuenoRegistrado,
    codigoUnion,
    generarCodigoUnionClinica,
    desactivarCodigoUnionClinica,
    desactivarColaborador,
    reactivarColaborador,
    aprobarSolicitudUnion,
    rechazarSolicitudUnion,
    transferirAdministracion,
    invitacionesPendientes,
    recursos,
    actualizarRecursosVisiblesColaborador,
    invitarColaborador,
    eliminarInvitacion,
    actualizarWhatsappInvitacion,
    actualizarCorreoInvitacion,
    eliminarColaborador,
    actualizarRolColaborador,
    actualizarWhatsappColaborador,
    actualizarNombreColaborador,
    actualizarCorreoColaborador,
    nombresDeDispositivos,
    setNombresDeDispositivos,
    miUid,
  } = usePatientData();

  const [nombreClinica, setNombreClinica] = useState(clinicInfo?.nombre ?? "");
  const [nombre, setNombre] = useState("");
  const [correo, setCorreo] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [rol, setRol] = useState<RolClinica>("colaborador");
  const [enviando, setEnviando] = useState(false);
  const [nombresEquipos, setNombresEquipos] = useState<NombresDeDispositivos>(nombresDeDispositivos);
  const [equiposGuardados, setEquiposGuardados] = useState(false);
  const nombresGuardadosJson = JSON.stringify(nombresDeDispositivos);
  useEffect(() => {
    setNombresEquipos(JSON.parse(nombresGuardadosJson));
  }, [nombresGuardadosJson]);
  const [colaboradorAEliminar, setColaboradorAEliminar] = useState<{
    memberId: string;
    nombre: string;
    correo: string;
    accion: "desactivar" | "eliminar";
  } | null>(null);
  const [nuevoDuenoUid, setNuevoDuenoUid] = useState("");
  const [confirmandoTransferencia, setConfirmandoTransferencia] = useState(false);
  const [errorTransferencia, setErrorTransferencia] = useState("");
  const [rolAlAprobar, setRolAlAprobar] = useState<Record<string, RolClinica>>({});
  const [errorCodigo, setErrorCodigo] = useState("");
  const [codigoCopiado, setCodigoCopiado] = useState(false);

  if (miRol !== "admin") {
    return (
      <div className="rounded-2xl border border-edge/10 bg-surface p-10 text-center text-sm text-ink/50">
        Solo un administrador de la clínica puede administrar colaboradores.
      </div>
    );
  }

  const puedeInvitar = nombre.trim().length > 0 && (correo.trim().length > 0 || whatsapp.trim().length > 0);

  const guardarNombreClinica = () => {
    if (!nombreClinica.trim()) return;
    setClinicInfo((prev) => ({ ...(prev ?? { ownerId: "", nombre: "" }), nombre: nombreClinica.trim() }));
  };

  const guardarNombresEquipos = () => {
    const limpios: NombresDeDispositivos = {};
    for (const equipo of ETIQUETAS_DISPOSITIVO) {
      const nombreEquipo = nombresEquipos[equipo]?.trim();
      if (nombreEquipo) limpios[equipo] = nombreEquipo;
    }
    setNombresDeDispositivos(limpios);
    setEquiposGuardados(true);
  };

  const invitar = async () => {
    if (!puedeInvitar) return;
    setEnviando(true);
    try {
      await invitarColaborador({ nombre: nombre.trim(), correo: correo.trim(), whatsapp: whatsapp.trim(), rol });
      setNombre("");
      setCorreo("");
      setWhatsapp("");
      setRol("colaborador");
    } catch (e) {
      window.alert(textoDeError(e, "No se pudo enviar la invitación. Inténtalo de nuevo."));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="space-y-6">
      {sinConexion && (
        <p role="status" data-aviso="equipo-sin-conexion" className="rounded-2xl border border-warning/30 bg-warning/10 px-4 py-3 text-sm text-warning">
          Sin internet puedes consultar tu equipo, pero los cambios de accesos y permisos necesitan conexión.
        </p>
      )}
      {/* Las ventanas de confirmación quedan fuera para que siempre se puedan cerrar. */}
      <fieldset disabled={sinConexion} className="min-w-0 space-y-6">
      <div className="rounded-2xl border border-edge/10 bg-surface p-6">
        <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-ink/60">
          Nombre de la clínica
        </h3>
        <p className="mb-3 text-xs text-ink/40">
          Así se identifica tu clínica cuando invitas a un colaborador.
        </p>
        <div className="flex gap-3">
          <input
            type="text"
            value={nombreClinica}
            onChange={(e) => manejarCambioNombre(e, setNombreClinica)}
            placeholder="Ej. Sonríe X Todos Dental"
            className={inputClass}
          />
          <button
            onClick={guardarNombreClinica}
            className="shrink-0 rounded-lg border border-accent/40 px-4 text-sm font-semibold text-accent transition-colors hover:bg-accent/10"
          >
            Guardar
          </button>
        </div>
      </div>

      <div className="rounded-2xl border border-edge/10 bg-surface p-6">
        <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-ink/60">
          Quién usa cada celular o equipo
        </h3>
        <p className="mb-3 text-xs text-ink/40">
          Si varias personas capturan con tu misma cuenta, MO guarda desde qué tipo de equipo se creó cada presupuesto
          nuevo y lo muestra con el nombre que pongas aquí (ej. iPhone: tu nombre; Xiaomi: recepción). Es una pista:
          lo más confiable es que cada persona tenga su propio acceso, en &quot;Invitar Colaborador&quot;. Lo ya
          capturado antes no se puede atribuir.
        </p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {ETIQUETAS_DISPOSITIVO.map((equipo) => (
            <label key={equipo} className="block text-xs text-ink/60">
              {equipo}
              <input
                type="text"
                value={nombresEquipos[equipo] ?? ""}
                onChange={(e) => {
                  setEquiposGuardados(false);
                  manejarCambioNombre(e, (v) => setNombresEquipos((prev) => ({ ...prev, [equipo]: v })));
                }}
                placeholder="Nombre de quien lo usa"
                className={`mt-1 ${inputClass}`}
              />
            </label>
          ))}
        </div>
        <div className="mt-3 flex items-center gap-3">
          <button
            onClick={guardarNombresEquipos}
            className="rounded-lg border border-accent/40 px-4 py-2 text-sm font-semibold text-accent transition-colors hover:bg-accent/10"
          >
            Guardar
          </button>
          {equiposGuardados && <span className="text-xs text-success">Guardado</span>}
        </div>
      </div>

      <div className="rounded-2xl border border-accent/30 bg-accent/10 p-4 text-sm text-accent">
        <p>
          Los colaboradores con rol &quot;Colaborador&quot; pueden ver y editar pacientes, agenda, recetas y
          presupuestos, y también ver y <strong>subir fotografías y archivos</strong> al expediente. Pero{" "}
          <strong>no</strong> ven pagos ni cortes de caja, y <strong>no pueden eliminar nada</strong>: si cometen un
          error, avisan al administrador para que lo corrija. Esa información y esas acciones quedan
          reservadas al dueño (rol &quot;Administrador&quot;).
        </p>
        <p className="mt-2">
          El rol &quot;Cirujano dentista&quot; es para un doctor que trabaja como empleado: atiende y edita
          pacientes, historia clínica, odontograma, recetas, notas y agenda, pero{" "}
          <strong>no puede eliminar nada</strong> (igual que el colaborador: ni pacientes, ni citas, ni presupuestos, ni notas) y tampoco ve
          finanzas. Si solo debe ver su propia agenda, límitalo en &quot;Calendarios que ve&quot;.
        </p>
        <p className="mt-2">
          Puedes invitar con correo, con WhatsApp, o con ambos. <strong>Ojo:</strong> MO solo inicia
          sesión por correo — si invitas nada más con WhatsApp, esa persona igual necesitará
          registrarse con algún correo, y la invitación no se le mostrará sola hasta que captures ese
          correo aquí (puedes agregarlo después, en la fila de la invitación pendiente).
        </p>
        <p className="mt-2">
          En &quot;Calendarios que ve&quot; controlas qué recursos (médicos/unidades) de la Agenda
          puede ver cada colaborador — por default ve todos; puedes limitarlo a solo uno o algunos
          (ej. solo la unidad de otro consultorio).
        </p>
      </div>

      {!hayOtroAdministrador(colaboradoresActivos, miUid) && (
        <div className="rounded-2xl border border-warning/40 bg-warning/10 p-4 text-sm text-ink/80" role="note">
          <p className="font-semibold text-ink">Tu clínica tiene un solo administrador</p>
          <p className="mt-1">
            Si pierdes tu correo o tu celular, nadie más podría administrar la clínica ni darte acceso de nuevo.
            Invita a una persona de confianza (tu socio, tu pareja o tu gerente) con el rol{" "}
            <strong>{etiquetaRolClinica.admin}</strong> en el formulario de abajo.
          </p>
        </div>
      )}

      <div className="space-y-3 rounded-2xl border border-edge/10 bg-surface p-6">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-ink/60">
          Invitar Colaborador
        </h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <input
            type="text"
            value={nombre}
            onChange={(e) => manejarCambioNombre(e, setNombre)}
            placeholder="Nombre completo"
            className={inputClass}
          />
          <input
            type="email"
            value={correo}
            onChange={(e) => setCorreo(e.target.value)}
            placeholder="correo@ejemplo.com"
            className={inputClass}
          />
          <input
            type="text"
            value={whatsapp}
            onChange={(e) => setWhatsapp(e.target.value)}
            placeholder="Número de WhatsApp"
            className={inputClass}
          />
          <select value={rol} onChange={(e) => setRol(e.target.value as RolClinica)} className={inputClass}>
            <option value="colaborador">{etiquetaRolClinica.colaborador}</option>
            <option value="odontologo">{etiquetaRolClinica.odontologo}</option>
            <option value="especialista">{etiquetaRolClinica.especialista}</option>
            <option value="admin">{etiquetaRolClinica.admin}</option>
          </select>
        </div>
        <p className="text-xs text-ink/50">
          <span className="font-semibold text-ink/70">{etiquetaRolClinica[rol]}:</span> {descripcionRolClinica[rol]}
        </p>
        <button
          onClick={invitar}
          disabled={!puedeInvitar || enviando}
          className="rounded-lg border border-accent/60 bg-accent/15 px-4 py-2 text-sm font-semibold text-accent transition-opacity hover:bg-accent/25 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {enviando ? "Enviando…" : "+ Invitar"}
        </button>
      </div>

      {invitacionesPendientes.length > 0 && (
        <div>
          <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-ink/60">
            Invitaciones Pendientes
          </h3>
          <div className="space-y-2">
            {invitacionesPendientes.map((inv) => {
              const inviteId = inv.id ?? `${inv.clinicId}_${inv.email}`;
              const telefonoLimpio = (inv.whatsapp ?? "").replace(/\D/g, "");
              return (
                <div
                  key={inviteId}
                  className="flex flex-col gap-3 rounded-xl border border-edge/10 bg-surface p-3 text-sm sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <span className="font-medium text-ink">{inv.nombre}</span>{" "}
                    <span className="text-ink/40">· {etiquetaRolClinica[inv.role] ?? inv.role}</span>
                    {!inv.email && (
                      <span className="ml-2 font-semibold text-danger">Sin correo — no se detectará sola</span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <CorreoCell
                      valor={inv.email}
                      onGuardar={(correo) => actualizarCorreoInvitacion(inviteId, correo)}
                    />
                    <WhatsappCell
                      valor={inv.whatsapp ?? ""}
                      onGuardar={(whatsapp) => actualizarWhatsappInvitacion(inviteId, whatsapp)}
                    />
                    <button
                      onClick={() =>
                        window.open(
                          `https://wa.me/${telefonoLimpio}?text=${encodeURIComponent(
                            buildMensajeInvitacion(inv.nombre, inv.nombreClinica, inv.email)
                          )}`,
                          "_blank"
                        )
                      }
                      disabled={!telefonoLimpio}
                      title={
                        telefonoLimpio
                          ? "Enviar/reenviar la invitación por WhatsApp"
                          : "Agrega un número de WhatsApp para poder enviarla por aquí"
                      }
                      className="flex items-center gap-1.5 rounded-lg border border-success/30 px-2.5 py-1.5 text-xs font-semibold text-success/80 transition-colors hover:border-success hover:text-success disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:border-success/30 disabled:hover:text-success/80"
                    >
                      <WhatsAppIcon />
                      Enviar por WhatsApp
                    </button>
                    <button
                      onClick={() => eliminarInvitacion(inviteId)}
                      className="text-xs font-semibold text-danger hover:text-danger"
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div>
        <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-ink/60">
          Colaboradores Activos
        </h3>
        {colaboradoresActivos.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-edge/15 bg-surface p-10 text-center text-sm text-ink/40">
            No hay colaboradores registrados
          </div>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-edge/10 bg-surface">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-edge/10 text-xs uppercase tracking-wide text-ink/40">
                  <th className="px-6 py-3 font-medium">Nombre</th>
                  <th className="px-6 py-3 font-medium">Correo</th>
                  <th className="px-6 py-3 font-medium">WhatsApp</th>
                  <th className="px-6 py-3 font-medium">Rol</th>
                  <th className="px-6 py-3 font-medium">Calendarios que ve</th>
                  <th className="px-6 py-3 font-medium">Permisos</th>
                  <th className="px-6 py-3 text-right font-medium">Acceso</th>
                </tr>
              </thead>
              <tbody>
                {colaboradoresActivos.map((c) => {
                  const memberId = `${c.clinicId}_${c.uid}`;
                  const esUnoMismo = c.uid === clinicInfo?.ownerId;
                  return (
                    <tr key={memberId} className="border-b border-edge/5 last:border-0">
                      <td className="px-6 py-3">
                        <NombreCell
                          valor={c.nombre}
                          onGuardar={(nombre) => actualizarNombreColaborador(memberId, nombre)}
                        />
                      </td>
                      <td className="px-6 py-3">
                        <CorreoCell
                          valor={c.correo}
                          onGuardar={(correo) => actualizarCorreoColaborador(memberId, correo)}
                        />
                      </td>
                      <td className="px-6 py-3">
                        <WhatsappCell
                          valor={c.whatsapp ?? ""}
                          onGuardar={(whatsapp) => actualizarWhatsappColaborador(memberId, whatsapp)}
                        />
                      </td>
                      <td className="px-6 py-3">
                        <select
                          value={c.role}
                          onChange={(e) => actualizarRolColaborador(memberId, e.target.value as RolClinica)}
                          disabled={esUnoMismo}
                          className="rounded-md border border-edge/10 bg-field px-2 py-1 text-xs text-ink disabled:opacity-40"
                        >
                          <option value="colaborador">{etiquetaRolClinica.colaborador}</option>
                          <option value="odontologo">{etiquetaRolClinica.odontologo}</option>
                          <option value="especialista">{etiquetaRolClinica.especialista}</option>
                          <option value="admin">{etiquetaRolClinica.admin}</option>
                        </select>
                      </td>
                      <td className="px-6 py-3">
                        {esUnoMismo ? (
                          <span className="text-xs text-ink/40">Todos (dueño de la clínica)</span>
                        ) : c.role === "especialista" ? (
                          <span className="text-xs text-ink/40">No usa la agenda</span>
                        ) : (
                          <RecursosVisiblesCell
                            recursos={recursos}
                            seleccionados={c.recursosVisibles}
                            onGuardar={(ids) => actualizarRecursosVisiblesColaborador(memberId, ids)}
                          />
                        )}
                      </td>
                      <td className="px-6 py-3">
                        {c.role === "admin" ? (
                          <span className="text-xs text-ink/40">Todo</span>
                        ) : c.role === "especialista" ? (
                          <CasosAsignadosCell
                            pacientes={patients}
                            asignados={c.casosAsignados}
                            onGuardar={(ids) => asignarCasosColaborador(memberId, ids)}
                          />
                        ) : (
                          <PermisosCell
                            permisoCobros={c.permisoCobros === true}
                            permisoClinico={c.permisoClinico !== false}
                            onCambiar={(cambios) => actualizarPermisosColaborador(memberId, cambios)}
                          />
                        )}
                      </td>
                      <td className="px-6 py-3 text-right">
                        {!esUnoMismo && (
                          <button
                            onClick={() =>
                              setColaboradorAEliminar({ memberId, nombre: c.nombre || c.correo, correo: c.correo, accion: "desactivar" })
                            }
                            className="text-xs font-semibold text-danger hover:text-danger"
                          >
                            Desactivar
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="space-y-3 rounded-2xl border border-edge/10 bg-surface p-6">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-ink/60">Código de la clínica</h3>
        <p className="text-xs text-ink/50">
          Comparte este código o el QR con quien quieras que se una al equipo. Escribirlo <strong>no da acceso</strong>:
          la persona queda en «Solicitudes para unirse» hasta que tú la apruebes y le elijas un rol. Si el código llega
          a manos equivocadas, desactívalo o genera uno nuevo.
        </p>
        {codigoUnion ? (
          <div className="flex flex-wrap items-center gap-5">
            <div className="rounded-xl bg-white p-2">
              <QRCodeSVG value={enlaceDeUnion(typeof window !== "undefined" ? window.location.origin : "", codigoUnion)} size={112} />
            </div>
            <div className="space-y-2">
              <div className="font-mono text-2xl font-semibold tracking-widest text-ink">{formatearCodigoUnion(codigoUnion)}</div>
              <div className="flex flex-wrap gap-3 text-xs font-semibold">
                <button
                  onClick={async () => {
                    await navigator.clipboard?.writeText(enlaceDeUnion(window.location.origin, codigoUnion)).catch(() => {});
                    setCodigoCopiado(true);
                    setTimeout(() => setCodigoCopiado(false), 2000);
                  }}
                  className="text-accent"
                >
                  {codigoCopiado ? "Liga copiada" : "Copiar liga"}
                </button>
                <button
                  onClick={() => generarCodigoUnionClinica().catch((e) => setErrorCodigo(e instanceof Error ? e.message : "No se pudo generar el código."))}
                  className="text-accent"
                >
                  Generar uno nuevo
                </button>
                <button onClick={() => desactivarCodigoUnionClinica()} className="text-danger">
                  Desactivar código
                </button>
              </div>
            </div>
          </div>
        ) : (
          <button
            onClick={() => {
              setErrorCodigo("");
              generarCodigoUnionClinica().catch((e) => setErrorCodigo(e instanceof Error ? e.message : "No se pudo generar el código."));
            }}
            className="rounded-lg border border-accent/60 bg-accent/15 px-4 py-2 text-sm font-semibold text-accent hover:bg-accent/25"
          >
            Generar código de la clínica
          </button>
        )}
        {errorCodigo && <p className="text-xs text-danger">{errorCodigo}</p>}
      </div>

      {solicitudesUnion.length > 0 && (
        <div>
          <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-ink/60">Solicitudes para unirse</h3>
          <p className="mb-2 text-xs text-ink/50">
            Estas personas escribieron el código de tu clínica. No tienen ningún acceso hasta que apruebes su solicitud y
            elijas su rol.
          </p>
          <div className="space-y-2">
            {solicitudesUnion.map((c) => {
              const memberId = `${c.clinicId}_${c.uid}`;
              const rolElegido = rolAlAprobar[memberId] ?? "colaborador";
              return (
                <div key={memberId} className="flex flex-col gap-3 rounded-xl border border-warning/30 bg-warning/5 p-3 text-sm sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <span className="font-medium text-ink">{c.nombre || "Sin nombre"}</span>{" "}
                    <span className="text-ink/50">{c.correo}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={rolElegido}
                      onChange={(e) => setRolAlAprobar((prev) => ({ ...prev, [memberId]: e.target.value as RolClinica }))}
                      className="rounded-md border border-edge/10 bg-field px-2 py-1 text-xs text-ink"
                    >
                      <option value="colaborador">{etiquetaRolClinica.colaborador}</option>
                      <option value="odontologo">{etiquetaRolClinica.odontologo}</option>
                      <option value="especialista">{etiquetaRolClinica.especialista}</option>
                      <option value="admin">{etiquetaRolClinica.admin}</option>
                    </select>
                    <button
                      onClick={() => aprobarSolicitudUnion(memberId, rolElegido)}
                      className="rounded-lg border border-success/40 px-3 py-1.5 text-xs font-semibold text-success hover:bg-success/10"
                    >
                      Aprobar
                    </button>
                    <button onClick={() => rechazarSolicitudUnion(memberId)} className="text-xs font-semibold text-danger">
                      Rechazar
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {colaboradoresInactivos.length > 0 && (
        <div>
          <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-ink/60">Accesos desactivados</h3>
          <p className="mb-2 text-xs text-ink/50">
            No pueden entrar. Su historial (notas firmadas, registros capturados) sigue disponible para el equipo.
          </p>
          <div className="space-y-2">
            {colaboradoresInactivos.map((c) => {
              const memberId = `${c.clinicId}_${c.uid}`;
              return (
                <div key={memberId} className="flex flex-col gap-2 rounded-xl border border-edge/10 bg-surface p-3 text-sm sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <span className="font-medium text-ink/70">{c.nombre || "Sin nombre"}</span>{" "}
                    <span className="text-ink/40">
                      {c.correo} · {etiquetaRolClinica[c.role] ?? c.role}
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <button onClick={() => reactivarColaborador(memberId)} className="text-xs font-semibold text-accent">
                      Reactivar
                    </button>
                    <button
                      onClick={() => setColaboradorAEliminar({ memberId, nombre: c.nombre || c.correo, correo: c.correo, accion: "eliminar" })}
                      className="text-xs font-semibold text-danger"
                    >
                      Eliminar registro
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {esDuenoRegistrado && (
        <div className="space-y-3 rounded-2xl border border-edge/10 bg-surface p-6">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-ink/60">Transferir la administración</h3>
          <p className="text-xs text-ink/50">
            Si cambia quien dirige la clínica, pásale la administración a otro administrador. La clínica conserva todo:
            pacientes, citas, expedientes, documentos y pagos. Tú sigues dentro como administrador, y después otro
            administrador puede desactivarte si ya no debes tener acceso.
          </p>
          {colaboradoresActivos.filter((c) => c.role === "admin" && c.uid !== clinicInfo?.ownerId).length === 0 ? (
            <p className="text-xs text-ink/40">Primero invita a la persona con el rol Administrador.</p>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <select
                value={nuevoDuenoUid}
                onChange={(e) => {
                  setNuevoDuenoUid(e.target.value);
                  setErrorTransferencia("");
                }}
                className={`${inputClass} max-w-xs`}
              >
                <option value="">Elige al nuevo administrador…</option>
                {colaboradoresActivos
                  .filter((c) => c.role === "admin" && c.uid !== clinicInfo?.ownerId)
                  .map((c) => (
                    <option key={c.uid} value={c.uid}>
                      {c.nombre || c.correo}
                    </option>
                  ))}
              </select>
              <button
                onClick={() => setConfirmandoTransferencia(true)}
                disabled={!nuevoDuenoUid}
                className="rounded-lg border border-accent/60 bg-accent/15 px-4 py-2 text-sm font-semibold text-accent disabled:cursor-not-allowed disabled:opacity-40"
              >
                Transferir
              </button>
            </div>
          )}
          {errorTransferencia && <p className="text-xs text-danger">{errorTransferencia}</p>}
        </div>
      )}

      <details className="rounded-2xl border border-edge/10 bg-surface p-6">
        <summary className="cursor-pointer text-sm font-semibold uppercase tracking-wide text-ink/60">
          Bitácora de accesos ({bitacoraAcceso.length})
        </summary>
        <p className="mt-3 text-xs text-ink/50">
          Quién invitó, aprobó, cambió o desactivó el acceso de alguien, y cuándo. Solo la ven los administradores y nadie
          puede editarla ni borrarla.
        </p>
        {bitacoraAcceso.length === 0 ? (
          <p className="mt-3 text-xs text-ink/40">Todavía no hay movimientos.</p>
        ) : (
          <ul className="mt-3 max-h-72 space-y-2 overflow-y-auto text-xs">
            {bitacoraAcceso.slice(0, 60).map((r, i) => {
              const fecha = fechaDeRegistroAcceso(r.en);
              return (
                <li key={r.id ?? i} className="rounded-lg border border-edge/10 px-3 py-2">
                  <span className="mr-2 rounded bg-accent/10 px-1.5 py-0.5 font-semibold text-accent">{etiquetaAccionAcceso[r.accion] ?? r.accion}</span>
                  <span className="text-ink/80">{describirRegistroAcceso(r)}</span>
                  <span className="ml-2 text-ink/40">
                    {fecha ? fecha.toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short" }) : "ahora"}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </details>
      </fieldset>

      {confirmandoTransferencia && (
        <ConfirmarEliminar
          titulo="¿Transferir la administración?"
          mensaje={`${colaboradoresActivos.find((c) => c.uid === nuevoDuenoUid)?.nombre || "Esa persona"} pasará a ser la dueña registrada de la clínica. La clínica conserva todos sus datos. Tú seguirás como administrador hasta que alguien te desactive.`}
          confirmLabel="Transferir"
          onCancel={() => setConfirmandoTransferencia(false)}
          onConfirm={async () => {
            setConfirmandoTransferencia(false);
            try {
              await transferirAdministracion(nuevoDuenoUid);
              setNuevoDuenoUid("");
            } catch (e) {
              setErrorTransferencia(e instanceof Error ? e.message : "No se pudo transferir la administración.");
            }
          }}
        />
      )}

      {colaboradorAEliminar && (
        <ConfirmarEliminar
          titulo={colaboradorAEliminar.accion === "desactivar" ? "¿Desactivar el acceso de esta persona?" : "¿Eliminar este registro?"}
          mensaje={
            colaboradorAEliminar.accion === "desactivar"
              ? `${colaboradorAEliminar.nombre} (${colaboradorAEliminar.correo}) perderá el acceso a la clínica de inmediato. Lo que firmó o capturó se conserva a su nombre en el historial, y puedes reactivarla cuando quieras.`
              : `Se borra el registro de ${colaboradorAEliminar.nombre} (${colaboradorAEliminar.correo}). Lo que firmó o capturó se conserva en el historial, pero esta acción no se puede deshacer.`
          }
          confirmLabel={colaboradorAEliminar.accion === "desactivar" ? "Desactivar" : "Eliminar"}
          onCancel={() => setColaboradorAEliminar(null)}
          onConfirm={() => {
            if (colaboradorAEliminar.accion === "desactivar") desactivarColaborador(colaboradorAEliminar.memberId);
            else eliminarColaborador(colaboradorAEliminar.memberId);
            setColaboradorAEliminar(null);
          }}
        />
      )}
    </div>
  );
}
