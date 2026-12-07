import type { Metadata } from "next";
import Link from "next/link";
import { Titulo } from "@/components/publico/MarcoPublico";
import { GUIAS } from "@/lib/contenidoPublico";

export const metadata: Metadata = {
  title: "Guías para dentistas: expediente, consentimiento, RPBI y más",
  description:
    "Guías prácticas para consultorios dentales en México: expediente clínico según la NOM-004, consentimiento informado, RPBI, recetas, presupuestos e inasistencias.",
  alternates: { canonical: "/guias" },
};

export default function IndiceGuias() {
  return (
    <>
      <Titulo subtitulo="Guías prácticas para llevar tu consultorio con orden, escritas pensando en el trabajo diario.">
        Guías para dentistas
      </Titulo>
      <ul className="grid gap-4 sm:grid-cols-2">
        {GUIAS.map((g) => (
          <li key={g.slug}>
            <Link
              href={`/guias/${g.slug}`}
              className="flex h-full flex-col rounded-2xl border border-edge/10 bg-surface p-5 transition-colors hover:border-accent/40"
            >
              <h2 className="text-lg font-semibold leading-snug text-ink">{g.titulo}</h2>
              <p className="mt-2 flex-1 text-sm leading-relaxed text-ink/60">{g.resumen}</p>
              <p className="mt-4 text-xs text-ink/40">
                {g.minutos} min de lectura · Actualizada en {g.actualizado}
              </p>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
