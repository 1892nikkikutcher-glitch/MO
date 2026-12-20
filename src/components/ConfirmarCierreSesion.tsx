"use client";

/** Aviso al cerrar sesión con cambios que todavía no llegaron al servidor (sin conexión o con señal débil). Cerrar
 * sesión no los borra del dispositivo, pero mientras no se vuelva a entrar con esta misma cuenta y con conexión, no
 * existen para los demás dispositivos (recepción, doctor, celular). */
export default function ConfirmarCierreSesion({
  onSeguir,
  onCerrar,
}: {
  onSeguir: () => void;
  onCerrar: () => void;
}) {
  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/60 px-4" role="alertdialog" aria-modal="true">
      <div className="w-full max-w-sm rounded-2xl border border-edge/10 bg-modal p-6 text-center shadow-xl">
        <h2 className="text-lg font-semibold text-ink">Hay cambios sin sincronizar</h2>
        <p className="mt-2 text-sm text-ink/70">
          Lo último que registraste en este dispositivo todavía no llega al servidor. Si cierras sesión ahora, se queda
          guardado aquí y se envía cuando vuelvas a entrar con esta misma cuenta y con conexión; mientras tanto, los demás
          dispositivos no lo verán.
        </p>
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
