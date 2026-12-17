"use client";

import { useEffect, useId, useRef, useState } from "react";

export type OpcionMenu = {
  etiqueta: string;
  onClick: () => void;
  deshabilitada?: boolean;
  peligrosa?: boolean;
};

/** Botón que despliega una lista corta de acciones (las ocasionales, para no llenar cada fila de botones). Se cierra al
 * elegir, al pulsar fuera o con Escape. El menú se abre hacia abajo y alineado al borde derecho, así cabe en pantallas
 * angostas sin cortarse. */
export default function MenuDesplegable({
  etiqueta,
  opciones,
  className = "",
  alinear = "derecha",
}: {
  etiqueta: string;
  opciones: OpcionMenu[];
  className?: string;
  alinear?: "derecha" | "izquierda";
}) {
  const [abierto, setAbierto] = useState(false);
  const contenedor = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: MouseEvent | TouchEvent) => {
      if (contenedor.current && !contenedor.current.contains(e.target as Node)) setAbierto(false);
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setAbierto(false);
      }
    };
    document.addEventListener("mousedown", fuera);
    document.addEventListener("touchstart", fuera);
    document.addEventListener("keydown", tecla);
    return () => {
      document.removeEventListener("mousedown", fuera);
      document.removeEventListener("touchstart", fuera);
      document.removeEventListener("keydown", tecla);
    };
  }, [abierto]);

  return (
    <div ref={contenedor} className="relative inline-block">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={abierto}
        aria-controls={id}
        onClick={() => setAbierto((v) => !v)}
        className={
          className ||
          "rounded-lg border border-edge/15 px-3 py-1.5 text-xs font-semibold text-ink/70 transition-colors hover:bg-surface"
        }
      >
        {etiqueta} <span aria-hidden="true">▾</span>
      </button>
      {abierto && (
        <ul
          id={id}
          role="menu"
          className={`absolute top-full z-30 mt-1 min-w-[11rem] overflow-hidden rounded-lg border border-edge/15 bg-modal py-1 shadow-card ${
            alinear === "derecha" ? "right-0" : "left-0"
          }`}
        >
          {opciones.map((o) => (
            <li key={o.etiqueta} role="none">
              <button
                type="button"
                role="menuitem"
                disabled={o.deshabilitada}
                onClick={() => {
                  setAbierto(false);
                  o.onClick();
                }}
                className={`block w-full px-3 py-2 text-left text-xs font-medium hover:bg-surface disabled:cursor-not-allowed disabled:opacity-40 ${
                  o.peligrosa ? "text-danger" : "text-ink/80"
                }`}
              >
                {o.etiqueta}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
