"use client";

import { apagarAvisos } from "@/lib/avisosCliente";
import { useEffect, useState, FormEvent } from "react";
import Link from "next/link";
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  type User,
} from "firebase/auth";
import { auth } from "@/lib/firebase";
import Dashboard from "@/components/Dashboard";
import ConfirmarCierreSesion from "@/components/ConfirmarCierreSesion";
import { probarEscriturasPendientes } from "@/lib/escriturasPendientes";
import { leerCola } from "@/lib/colaSinConexion";
import { resumirCola, textoDePendientes } from "@/lib/colaSinConexionPuro";
import { enLineaAhora } from "@/lib/useEstadoConexion";
import { AVISO_PENDIENTES_EN_DISPOSITIVO, decidirLimpieza } from "@/lib/limpiezaAlSalirPuro";
import {
  cerrarSesionConservandoPendientes,
  clavesActualesDeAlmacenamiento,
  hayPendientesDeOtraSesion,
  limpiarDatosDelDispositivo,
  marcarPendientesAlSalir,
} from "@/lib/limpiezaAlSalir";
import AvisoCorreoSugerido from "@/components/AvisoCorreoSugerido";
import { sugerirCorreo } from "@/lib/correoSugerencia";
import { CAMPANA_ANIO_GRATIS, REFERIDOS } from "@/lib/planesConfig";
import { normalizarCodigoReferido, type TipoCuenta } from "@/lib/anioGratis";
import { DURACION_PRUEBA_DIAS } from "@/lib/patientData";
import { normalizarWhatsappMx } from "@/lib/avisoAnioGratis";
import { CLAVE_CODIGO_REFERIDO, CLAVE_TIPO_CUENTA, CLAVE_WHATSAPP } from "@/components/GestorAnioGratis";

type View = "login" | "register" | "forgot";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function Home() {
  const [view, setView] = useState<View>("login");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [confirmarSalida, setConfirmarSalida] = useState(false);
  const [pendientesDeCola, setPendientesDeCola] = useState("");
  const [hayPendientesAlSalir, setHayPendientesAlSalir] = useState(true);
  const [sinConexionAlSalir, setSinConexionAlSalir] = useState(false);
  // Mientras se borran los datos de este dispositivo tras cerrar sesión (la página se recarga al terminar).
  const [limpiando, setLimpiando] = useState(false);
  // Cambios sin enviar que dejó una sesión anterior en este dispositivo (se avisa en la pantalla de entrada).
  const [pendientesDeSesionAnterior, setPendientesDeSesionAnterior] = useState(false);
  // Campaña "Año gratis": lugares que quedan (null = aún no se sabe o no se pudo consultar: no se muestra nada).
  const [lugares, setLugares] = useState<number | null>(null);
  const [llegoPorInvitacion, setLlegoPorInvitacion] = useState(false);
  const [tipoCuenta, setTipoCuenta] = useState<TipoCuenta>("consultorio");
  const [whatsapp, setWhatsapp] = useState("");

  useEffect(() => {
    // Quien llega por la liga de un colega (?ref=CODIGO) abre directo el registro, y el código se guarda
    // para aplicarlo cuando su cuenta ya exista (ver GestorAnioGratis).
    try {
      const codigo = normalizarCodigoReferido(new URLSearchParams(window.location.search).get("ref"));
      if (codigo) {
        localStorage.setItem(CLAVE_CODIGO_REFERIDO, codigo);
        setLlegoPorInvitacion(true);
        setView("register");
      } else if (localStorage.getItem(CLAVE_CODIGO_REFERIDO)) {
        setLlegoPorInvitacion(true);
      }
    } catch {
      // sin almacenamiento o sin URL: se entra normal
    }
    if (!CAMPANA_ANIO_GRATIS.activa) return;
    let cancelado = false;
    fetch("/api/fundadores")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!cancelado && d && typeof d.restantes === "number") setLugares(d.restantes);
      })
      .catch(() => {});
    return () => {
      cancelado = true;
    };
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setCheckingSession(false);
      if (!u) setPendientesDeSesionAnterior(hayPendientesDeOtraSesion());
    });
    return unsubscribe;
  }, []);

  // La promoción se muestra mientras la campaña siga abierta y queden lugares (y no en "olvidé mi contraseña").
  const hayPromocion = CAMPANA_ANIO_GRATIS.activa && lugares !== null && lugares > 0 && view !== "forgot";
  const porcentajeOcupado = lugares === null ? 0 : Math.round(((CAMPANA_ANIO_GRATIS.cupo - lugares) / CAMPANA_ANIO_GRATIS.cupo) * 100);

  const resetMessages = () => {
    setError(null);
    setSuccess(null);
  };

  const switchView = (v: View) => {
    resetMessages();
    setPassword("");
    setView(v);
  };

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    resetMessages();

    if (!EMAIL_RE.test(email)) {
      setError("Ingresa un correo electrónico válido.");
      return;
    }

    setIsLoading(true);
    try {
      await signInWithEmailAndPassword(auth, email, password);
      setSuccess("¡Bienvenido de nuevo!");
    } catch (err: any) {
      setError(
        err.code === "auth/invalid-credential"
          ? "Correo o contraseña incorrectos. Si aún no tienes cuenta, regístrate primero."
          : "No se pudo iniciar sesión. Inténtalo de nuevo."
      );
    } finally {
      setIsLoading(false);
    }
  };

  const [sugerenciaCorreo, setSugerenciaCorreo] = useState<string | null>(null);
  const [ignorarSugerencia, setIgnorarSugerencia] = useState(false);

  const handleRegister = async (e: FormEvent) => {
    e.preventDefault();
    resetMessages();

    if (!EMAIL_RE.test(email)) {
      setError("Ingresa un correo electrónico válido.");
      return;
    }
    // Un correo con error de dedo (…@gmail.con) crea una cuenta que nunca se
    // podrá verificar: se avisa antes, con la corrección sugerida.
    if (!ignorarSugerencia) {
      const sugerido = sugerirCorreo(email);
      if (sugerido) {
        setSugerenciaCorreo(sugerido);
        return;
      }
    }
    if (password.length < 6) {
      setError("La contraseña debe tener al menos 6 caracteres.");
      return;
    }
    const whatsappValido = normalizarWhatsappMx(whatsapp);
    if (!whatsappValido) {
      setError("Escribe tu número de WhatsApp a 10 dígitos (por ejemplo 55 1234 5678).");
      return;
    }

    setIsLoading(true);
    try {
      // Lo elegido se guarda antes de crear la cuenta: al entrar, GestorAnioGratis lo manda al servidor al reclamar el año.
      try {
        localStorage.setItem(CLAVE_WHATSAPP, whatsappValido);
        localStorage.setItem(CLAVE_TIPO_CUENTA, tipoCuenta);
      } catch {
        // sin almacenamiento: se tratará como consultorio
      }
      await createUserWithEmailAndPassword(auth, email, password);
      setSuccess("¡Cuenta creada con éxito!");
    } catch (err: any) {
      setError(
        err.code === "auth/email-already-in-use"
          ? "Ya existe una cuenta con ese correo."
          : "No se pudo crear la cuenta. Inténtalo de nuevo."
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleForgotPassword = async (e: FormEvent) => {
    e.preventDefault();
    resetMessages();

    if (!EMAIL_RE.test(email)) {
      setError("Ingresa un correo electrónico válido.");
      return;
    }

    setIsLoading(true);
    try {
      await sendPasswordResetEmail(auth, email);
      setSuccess("Revisa tu correo para restablecer tu contraseña.");
    } catch (err: any) {
      setError("No se pudo enviar el correo. Verifica la dirección e inténtalo de nuevo.");
    } finally {
      setIsLoading(false);
    }
  };

  /** Lo que de esta cuenta sigue sin llegar al servidor: la cola del dispositivo y las escrituras de Firestore. */
  const evaluarPendientes = async (uid: string) => {
    const resumen = resumirCola(leerCola().filter((t) => t.uid === uid));
    const enCola = textoDePendientes(resumen);
    const escrituras = enCola ? true : await probarEscriturasPendientes();
    return { enCola, escrituras, tareasSinEnviar: resumen.sinEnviar };
  };

  /** Cierra la sesión. Sin nada por enviar, además borra los datos de pacientes que el modo sin conexión dejó en el
   * dispositivo (caché de Firestore, membresía recordada) y recarga; con pendientes no borra nada y deja una marca para
   * que otra cuenta no destruya esos cambios. Ver limpiezaAlSalirPuro.ts. */
  const cerrarSesion = async () => {
    if (!user) return;
    const uid = user.uid;
    const pendientes = await evaluarPendientes(uid);
    const decision = decidirLimpieza({
      uid,
      escriturasPendientes: pendientes.escrituras,
      tareasSinEnviar: pendientes.tareasSinEnviar,
      clavesDeAlmacenamiento: clavesActualesDeAlmacenamiento(),
    });
    // Quien cierra sesión deja de recibir alertas en este celular. Con mala señal no se espera más de 3 s.
    await Promise.race([apagarAvisos().catch(() => undefined), new Promise((listo) => setTimeout(listo, 3000))]);
    setEmail("");
    setPassword("");
    switchView("login");
    if (!decision.limpiar) {
      // Por "otra-cuenta" no hay nada propio por enviar: no se deja marca, solo se respeta la de la otra cuenta.
      if (decision.razon !== "otra-cuenta") marcarPendientesAlSalir(uid);
      await cerrarSesionConservandoPendientes(() => auth.signOut());
      return;
    }
    setLimpiando(true);
    await auth.signOut();
    await limpiarDatosDelDispositivo(uid);
    window.location.assign("/");
  };

  if (limpiando) {
    return (
      <main className="bg-app flex min-h-screen items-center justify-center px-4 text-center" data-estado="limpiando-dispositivo">
        <p className="text-sm text-ink/70">Cerrando sesión y borrando de este dispositivo los datos de pacientes…</p>
      </main>
    );
  }

  if (checkingSession) {
    return <main className="bg-app flex min-h-screen items-center justify-center" />;
  }

  if (user) {
    return (
      <>
        <Dashboard
          uid={user.uid}
          userEmail={user.email ?? ""}
          onLogout={async () => {
            // Con cambios que aún no llegan al servidor, o sin conexión (no se podría volver a entrar), se pregunta
            // antes: ver ConfirmarCierreSesion. Lo que espera en la cola del dispositivo también cuenta.
            const pendientes = await evaluarPendientes(user.uid);
            const sinConexion = !enLineaAhora();
            const hayPendientes = pendientes.escrituras;
            setPendientesDeCola(pendientes.enCola);
            setHayPendientesAlSalir(hayPendientes);
            setSinConexionAlSalir(sinConexion);
            if (hayPendientes || sinConexion) setConfirmarSalida(true);
            else void cerrarSesion();
          }}
        />
        {confirmarSalida && (
          <ConfirmarCierreSesion
            pendientesDeCola={pendientesDeCola}
            hayPendientes={hayPendientesAlSalir}
            sinConexion={sinConexionAlSalir}
            onSeguir={() => setConfirmarSalida(false)}
            onCerrar={() => {
              setConfirmarSalida(false);
              void cerrarSesion();
            }}
          />
        )}
      </>
    );
  }

  return (
    <main className="bg-app flex min-h-screen flex-col items-center justify-center px-4">
      <div
        className="flex h-60 w-60 items-center justify-center rounded-full border-2 border-premium"
        style={{ boxShadow: "0 0 28px 2px rgb(var(--premium-rgb) / 0.5)" }}
      >
        {/* El texto es transparente (degradado recortado), así que la sombra va con drop-shadow: un text-shadow se vería a través de las letras. */}
        <h1
          className="bg-gradient-to-r from-[#FF5757] via-[#D946EF] to-[#3B82F6] bg-clip-text px-3 text-transparent logo-mo"
          style={{ filter: "drop-shadow(0 4px 6px rgb(0 0 0 / 0.2))" }}
        >
          MO
        </h1>
      </div>
      <p className="mt-2 text-lg font-medium uppercase tracking-widest text-ink/50">
        Salud Bucal Universal
      </p>

      {pendientesDeSesionAnterior && view === "login" && (
        <p
          role="status"
          data-aviso="pendientes-sesion-anterior"
          className="mt-6 w-full max-w-md rounded-lg border border-warning/40 bg-warning/10 px-4 py-3 text-center text-xs text-ink/80"
        >
          {AVISO_PENDIENTES_EN_DISPOSITIVO}
        </p>
      )}

      {hayPromocion && lugares !== null && (
        <section
          aria-label="Promoción: un año gratis para los primeros consultorios"
          className="mt-8 w-full max-w-md overflow-hidden rounded-2xl border border-edge/10 bg-modal text-ink shadow-2xl"
        >
          {/* Colores del tema (superficie, texto y dorado de la app): se ven bien en claro y oscuro y no desentonan con el resto. */}
          {view === "register" && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src="/campana/anio-gratis.webp"
              alt="1 año gratis para los primeros 300 consultorios que se registren en MO"
              width={1122}
              height={1402}
              className="block h-auto w-full"
            />
          )}
          <div className="px-6 py-6 text-center">
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-ink/60">🎁 Promoción de lanzamiento</p>
            <p className="mt-2 text-3xl font-extrabold leading-tight sm:text-4xl">
              Usa MO
              <span className="mx-1 inline-block rounded-md bg-accent/15 px-3 py-0.5 text-accent">1 año gratis</span>
            </p>

            <p className="mt-5 text-6xl font-black leading-none tabular-nums text-accent" aria-live="polite">
              {lugares}
            </p>
            <p className="mt-1 text-sm font-semibold">
              {lugares === 1 ? "lugar disponible" : "lugares disponibles"} de {CAMPANA_ANIO_GRATIS.cupo}
            </p>
            <div className="mx-auto mt-3 h-2.5 w-full max-w-xs overflow-hidden rounded-full bg-ink/10" role="img" aria-label={`${porcentajeOcupado}% de los lugares ya se ocuparon`}>
              <div className="h-full rounded-full bg-accent" style={{ width: `${Math.max(porcentajeOcupado, 3)}%` }} />
            </div>
            <p className="mt-1.5 text-xs text-ink/50">Para los primeros {CAMPANA_ANIO_GRATIS.cupo} consultorios en registrarse.{lugares < CAMPANA_ANIO_GRATIS.cupo ? ` ¡Ya se ocuparon ${CAMPANA_ANIO_GRATIS.cupo - lugares}!` : ""}</p>
            <p className="mt-1 text-[11px] text-ink/40">Beneficio para consultorios; no aplica al plan de Clínicas.</p>

            {view === "login" && (
              <>
                <ul className="mx-auto mt-5 max-w-xs space-y-1.5 text-left text-sm font-medium">
                  {["Aumenta tus ingresos", "Organiza tus pendientes", "Ayuda a que tus pacientes regresen a sus citas"].map((t) => (
                    <li key={t} className="flex gap-2">
                      <span className="font-bold text-success" aria-hidden>
                        ✓
                      </span>
                      {t}
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  onClick={() => switchView("register")}
                  className="mt-5 w-full rounded-lg bg-accent py-2.5 text-sm font-semibold text-black transition-opacity hover:opacity-90"
                >
                  Quiero mi año gratis
                </button>
              </>
            )}
            {llegoPorInvitacion && (
              <p className="mt-4 rounded-lg bg-ink/5 px-3 py-2 text-xs text-ink/70">
                Te invitó un colega: cuando registres tu primer paciente, los dos ganan {REFERIDOS.diasParaElInvitado} días más.
              </p>
            )}
          </div>
        </section>
      )}

      <div className={`${hayPromocion && lugares !== null ? "mt-6" : "mt-12"} w-full max-w-sm rounded-2xl border border-edge/10 bg-modal p-8`}>
        {view !== "forgot" && (
          <div className="mb-6 flex rounded-lg bg-inset p-1 text-sm font-medium">
            <button
              onClick={() => switchView("login")}
              className={`flex-1 rounded-md py-2 transition-colors ${
                view === "login" ? "bg-accent/15 text-accent" : "text-ink/50"
              }`}
            >
              Iniciar Sesión
            </button>
            <button
              onClick={() => switchView("register")}
              className={`flex-1 rounded-md py-2 transition-colors ${
                view === "register" ? "bg-accent/15 text-accent" : "text-ink/50"
              }`}
            >
              Registrarse
            </button>
          </div>
        )}

        {(error || success) && (
          <div
            className={`mb-4 rounded-lg px-3 py-2 text-xs ${
              error ? "bg-danger/10 text-danger" : "bg-success/10 text-success"
            }`}
          >
            {error || success}
          </div>
        )}

        {view === "login" && (
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-ink/60">
                Correo electrónico
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="tu@email.com"
                required
                className="w-full rounded-lg border border-edge/10 bg-field px-3 py-2 text-sm text-ink placeholder-ink/30 outline-none focus:border-accent/60"
              />
            </div>
            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="block text-xs font-medium text-ink/60">
                  Contraseña
                </label>
                <button
                  type="button"
                  onClick={() => switchView("forgot")}
                  className="text-xs font-medium text-accent hover:text-accent/80"
                >
                  ¿Olvidé mi contraseña?
                </button>
              </div>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
                className="w-full rounded-lg border border-edge/10 bg-field px-3 py-2 text-sm text-ink placeholder-ink/30 outline-none focus:border-accent/60"
              />
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="mt-2 w-full rounded-lg bg-accent py-2.5 text-sm font-semibold text-black transition-opacity hover:opacity-90 disabled:opacity-60"
            >
              {isLoading ? "Ingresando..." : "Iniciar Sesión"}
            </button>
          </form>
        )}

        {view === "register" && (
          <form onSubmit={handleRegister} className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-ink/60">
                Correo electrónico
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setSugerenciaCorreo(null);
                  setIgnorarSugerencia(false);
                }}
                placeholder="tu@email.com"
                required
                className="w-full rounded-lg border border-edge/10 bg-field px-3 py-2 text-sm text-ink placeholder-ink/30 outline-none focus:border-accent/60"
              />
              {sugerenciaCorreo && (
                <div className="mt-2">
                  <AvisoCorreoSugerido
                    sugerencia={sugerenciaCorreo}
                    onUsar={() => {
                      setEmail(sugerenciaCorreo);
                      setSugerenciaCorreo(null);
                    }}
                    onContinuar={() => {
                      setIgnorarSugerencia(true);
                      setSugerenciaCorreo(null);
                    }}
                  />
                </div>
              )}
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink/60">
                Contraseña
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
                className="w-full rounded-lg border border-edge/10 bg-field px-3 py-2 text-sm text-ink placeholder-ink/30 outline-none focus:border-accent/60"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink/60">WhatsApp</label>
              <input
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                placeholder="10 dígitos, ej. 55 1234 5678"
                required
                className="w-full rounded-lg border border-edge/10 bg-field px-3 py-2 text-sm text-ink placeholder-ink/30 outline-none focus:border-accent/60"
              />
              <p className="mt-1 text-[11px] text-ink/40">Solo para avisarte de novedades y promociones de MO. Nunca lo compartimos.</p>
            </div>
            <fieldset>
              <legend className="mb-1 block text-xs font-medium text-ink/60">¿Cómo trabajas?</legend>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { valor: "consultorio", titulo: "Consultorio", detalle: "1 o 2 unidades" },
                    { valor: "clinica", titulo: "Clínica", detalle: "3 unidades o más" },
                  ] as const
                ).map((op) => (
                  <label
                    key={op.valor}
                    className={`cursor-pointer rounded-lg border px-3 py-2 text-center transition-colors ${
                      tipoCuenta === op.valor ? "border-accent/60 bg-accent/15 text-accent" : "border-edge/10 text-ink/60 hover:bg-surface"
                    }`}
                  >
                    <input
                      type="radio"
                      name="tipoCuenta"
                      value={op.valor}
                      checked={tipoCuenta === op.valor}
                      onChange={() => setTipoCuenta(op.valor)}
                      className="sr-only"
                    />
                    <span className="block text-sm font-semibold">{op.titulo}</span>
                    <span className="block text-[11px] opacity-70">{op.detalle}</span>
                  </label>
                ))}
              </div>
              {tipoCuenta === "clinica" && (
                <p className="mt-2 text-xs text-ink/50">
                  El año gratis es solo para consultorios. Tu cuenta tendrá la prueba de {DURACION_PRUEBA_DIAS} días y después eliges el plan de Clínicas.
                </p>
              )}
            </fieldset>

            <button
              type="submit"
              disabled={isLoading}
              className="mt-2 w-full rounded-lg bg-accent py-2.5 text-sm font-semibold text-black transition-opacity hover:opacity-90 disabled:opacity-60"
            >
              {isLoading ? "Creando cuenta..." : "Crear Cuenta"}
            </button>
          </form>
        )}

        {view === "forgot" && (
          <form onSubmit={handleForgotPassword} className="space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-ink">
                Restablecer contraseña
              </h2>
              <p className="mt-1 text-xs text-ink/50">
                Ingresa tu correo y te enviaremos instrucciones para
                restablecer tu contraseña.
              </p>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink/60">
                Correo electrónico
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="tu@email.com"
                required
                className="w-full rounded-lg border border-edge/10 bg-field px-3 py-2 text-sm text-ink placeholder-ink/30 outline-none focus:border-accent/60"
              />
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="mt-2 w-full rounded-lg bg-accent py-2.5 text-sm font-semibold text-black transition-opacity hover:opacity-90 disabled:opacity-60"
            >
              {isLoading ? "Enviando..." : "Enviar Instrucciones"}
            </button>

            <button
              type="button"
              onClick={() => switchView("login")}
              className="w-full text-center text-xs font-medium text-ink/50 hover:text-ink"
            >
              Volver a Iniciar Sesión
            </button>
          </form>
        )}
      </div>

      {/* Enlaces públicos: qué es MO, guías, privacidad y términos (se leen sin iniciar sesión). */}
      <nav aria-label="Información de MO" className="mt-8 flex max-w-md flex-wrap justify-center gap-x-5 gap-y-2 pb-8 text-xs text-ink/50">
        <Link href="/que-es-mo" className="transition-colors hover:text-ink">Qué es MO</Link>
        <Link href="/preguntas-frecuentes" className="transition-colors hover:text-ink">Preguntas frecuentes</Link>
        <Link href="/guias" className="transition-colors hover:text-ink">Guías para dentistas</Link>
        <Link href="/privacidad" className="transition-colors hover:text-ink">Privacidad</Link>
        <Link href="/terminos" className="transition-colors hover:text-ink">Términos</Link>
      </nav>
    </main>
  );
}
