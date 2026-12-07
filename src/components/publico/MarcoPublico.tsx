import Link from "next/link";
import type { Bloque } from "@/lib/contenidoPublico";

/** Enlaces de las páginas públicas: los usan el encabezado, el pie y la pantalla de entrada. */
export const ENLACES_PUBLICOS = [
  { href: "/que-es-mo", texto: "Qué es MO" },
  { href: "/preguntas-frecuentes", texto: "Preguntas frecuentes" },
  { href: "/guias", texto: "Guías para dentistas" },
  { href: "/privacidad", texto: "Privacidad" },
  { href: "/terminos", texto: "Términos" },
];

/** Marco de las páginas públicas (sin sesión): encabezado, contenido y pie. Aquí no hay datos de pacientes. */
export default function MarcoPublico({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-app min-h-screen text-ink">
      <header className="border-b border-edge/10 bg-modal-solid">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 py-4">
          <Link href="/" className="flex items-baseline gap-2">
            <span
              className="bg-gradient-to-r from-[#FF5757] via-[#D946EF] to-[#3B82F6] bg-clip-text text-2xl font-extrabold tracking-tight text-transparent"
              style={{ fontFamily: "ui-sans-serif, system-ui, sans-serif" }}
            >
              MO
            </span>
            <span className="text-xs font-medium uppercase tracking-widest text-ink/50">Mi Odontólogo</span>
          </Link>
          <nav aria-label="Principal" className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
            {ENLACES_PUBLICOS.slice(0, 3).map((e) => (
              <Link key={e.href} href={e.href} className="text-ink/70 transition-colors hover:text-ink">
                {e.texto}
              </Link>
            ))}
            <Link href="/" className="rounded-lg bg-accent px-3.5 py-1.5 text-sm font-semibold text-black transition-opacity hover:opacity-90">
              Iniciar sesión
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-3 py-8 sm:px-5 sm:py-10">
        {/* Panel sólido: en el tema claro el fondo es un degradado de colores y el texto largo se lee mal sobre él. */}
        <div className="rounded-2xl border border-edge/10 bg-modal-solid p-5 shadow-card sm:p-10">{children}</div>
      </main>

      <footer className="border-t border-edge/10 bg-modal-solid">
        <div className="mx-auto max-w-4xl space-y-3 px-5 py-8 text-xs text-ink/60">
          <nav aria-label="Pie de página" className="flex flex-wrap gap-x-5 gap-y-2">
            {ENLACES_PUBLICOS.map((e) => (
              <Link key={e.href} href={e.href} className="transition-colors hover:text-ink">
                {e.texto}
              </Link>
            ))}
          </nav>
          <p>© 2026 MO · Mi Odontólogo. Plataforma para consultorios dentales.</p>
        </div>
      </footer>
    </div>
  );
}

/** Título de página: un solo h1 por página. */
export function Titulo({ children, subtitulo }: { children: React.ReactNode; subtitulo?: string }) {
  return (
    <div className="mb-8">
      <h1 className="text-3xl font-bold leading-tight text-ink sm:text-4xl">{children}</h1>
      {subtitulo && <p className="mt-3 max-w-2xl text-base leading-relaxed text-ink/60">{subtitulo}</p>}
    </div>
  );
}

/** Pinta los bloques de un texto largo (encabezados, párrafos y listas) con el mismo estilo en todas las páginas. */
export function Prosa({ bloques }: { bloques: Bloque[] }) {
  return (
    <div className="max-w-2xl space-y-4 text-[15px] leading-relaxed text-ink/80">
      {bloques.map((b, i) => {
        if (b.tipo === "h2") {
          return (
            <h2 key={i} className="pt-4 text-xl font-semibold text-ink">
              {b.texto}
            </h2>
          );
        }
        if (b.tipo === "ul") {
          return (
            <ul key={i} className="list-disc space-y-1.5 pl-5 marker:text-ink/40">
              {b.items.map((it, j) => (
                <li key={j}>{it}</li>
              ))}
            </ul>
          );
        }
        return <p key={i}>{b.texto}</p>;
      })}
    </div>
  );
}
