"use client";

/** Aviso al cerrar sesión cuando no es un cierre limpio:
 *  - con cambios que todavía no llegaron al servidor (sin conexión o con señal débil): cerrar sesión no los borra del
 *    dispositivo, pero mientras no se vuelva a entrar con esta misma cuenta y con conexión, no existen para los demás
 *    dispositivos (recepción, doctor, celular);
 *  - sin conexión y sin pendientes: al cerrar sesión se borran los datos de pacientes de este dispositivo y, sin internet,
 *    no se podrá volver a entrar hasta que regrese la señal. */
export default function ConfirmarCierreSesion({
  hayPendientes = true,
  sinConexion = false,
  pendientesDeCola,
  onSeguir,
  onCerrar,
}: {
  /** Hay cambios por enviar (escrituras de Firestore o cola del dispositivo). */
  hayPendientes?: boolean;
  /** El dispositivo no tiene conexión en este momento. */
  sinConexion?: boolean;
  /** Lo que espera en la cola de este dispositivo, en texto ("1 devolución por confirmar · 2 fotos por subir"); vacío si nada. */
  pendientesDeCola?: string;
  onSeguir: () => void;
  onCerrar: () => void;
}) {
  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/60 px-4" role="alertdialog" aria-modal="true">
      <div className="w-full max-w-sm rounded-2xl border border-edge/10 bg-modal p-6 text-center shadow-xl">
        {hayPendientes ? (
          <>
            <h2 className="text-lg font-semibold text-ink">Hay cambios sin sincronizar</h2>
            <p className="mt-2 text-sm text-ink/70">
              Lo último que registraste en este dispositivo todavía no llega al servidor. Si cierras sesión ahora, se queda
              guardado aquí y se envía cuando vuelvas a entrar con esta misma cuenta y con conexión; mientras tanto, los demás
              dispositivos no lo verán.
            </p>
            {pendientesDeCola && (
              <p data-cierre="cola" className="mt-2 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-ink/80">
                Además tienes <strong>{pendientesDeCola}</strong>. Se envían solas cuando vuelvas a entrar con esta cuenta y con
                conexión; si es una devolución, no entregues el dinero hasta que aparezca confirmada.
              </p>
            )}
            <p data-cierre="privacidad" className="mt-2 text-xs text-ink/60">
              Privacidad: por eso, esta vez los datos de pacientes que MO guarda en este dispositivo para trabajar sin conexión
              NO se borran. Se borran solos al cerrar sesión cuando todo ya se envió. Si el equipo es compartido, vuelve a
              entrar y deja que se envíe antes de dejarlo.
            </p>
          </>
        ) : (
          <>
            <h2 className="text-lg font-semibold text-ink">Estás sin conexión</h2>
            <p data-cierre="sin-conexion" className="mt-2 text-sm text-ink/70">
              Si cierras sesión ahora no podrás volver a entrar hasta que regrese el internet, y MO borrará de este dispositivo
              los datos de pacientes que guardó para trabajar sin conexión. Lo que ya registraste está enviado.
            </p>
          </>
        )}
        {sinConexion && hayPendientes && (
          <p data-cierre="sin-conexion" className="mt-2 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-ink/80">
            Estás sin conexión: no podrás volver a entrar hasta que regrese el internet.
          </p>
        )}
        <button
          onClick={onSeguir}
          className="mt-5 w-full rounded-lg bg-accent py-2.5 text-sm font-semibold text-black transition-opacity hover:opacity-90"
        >
          Seguir trabajando
        </button>
        <button onClick={onCerrar} className="mt-2 w-full py-1 text-xs text-ink/50 transition-colors hover:text-ink/80">
          Cerrar sesión de todos modos
        </button>
      </div>
    </div>
  );
}
