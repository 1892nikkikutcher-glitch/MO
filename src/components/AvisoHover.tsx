"use client";

import { useState } from "react";

/** Cuadro de información que aparece al instante al acercar el cursor (o al enfocar con el teclado), a diferencia del
 * `title` del navegador, que tarda más de un segundo. Va con posición fija para que no lo recorte una tabla con scroll. */
export default function AvisoHover({ texto, children }: { texto: string; children: React.ReactNode }) {
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);

  const mostrar = (el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    setPos({ x: r.left + r.width / 2, y: r.top });
  };

  return (
    <span
      className="inline-block"
      onMouseEnter={(e) => mostrar(e.currentTarget)}
      onMouseLeave={() => setPos(null)}
      onFocus={(e) => mostrar(e.currentTarget)}
      onBlur={() => setPos(null)}
    >
      {children}
      {pos && (
        <span
          role="tooltip"
          style={{ position: "fixed", left: pos.x, top: pos.y - 8, transform: "translate(-50%, -100%)" }}
          className="pointer-events-none z-50 whitespace-nowrap rounded-md border border-edge/15 bg-modal-solid px-2.5 py-1 text-xs font-medium text-ink shadow-card"
        >
          {texto}
        </span>
      )}
    </span>
  );
}
