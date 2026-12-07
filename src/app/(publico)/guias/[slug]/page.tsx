import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Prosa } from "@/components/publico/MarcoPublico";
import { AVISO_GUIAS, GUIAS, SITIO_URL } from "@/lib/contenidoPublico";

type Props = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return GUIAS.map((g) => ({ slug: g.slug }));
}

export const dynamicParams = false;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const guia = GUIAS.find((g) => g.slug === slug);
  if (!guia) return {};
  return {
    title: guia.titulo,
    description: guia.resumen,
    alternates: { canonical: `/guias/${guia.slug}` },
    openGraph: { title: guia.titulo, description: guia.resumen, type: "article", locale: "es_MX" },
  };
}

export default async function PaginaGuia({ params }: Props) {
  const { slug } = await params;
  const guia = GUIAS.find((g) => g.slug === slug);
  if (!guia) notFound();

  const otras = GUIAS.filter((g) => g.slug !== guia.slug).slice(0, 3);
  const datosEstructurados = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: guia.titulo,
    description: guia.resumen,
    inLanguage: "es-MX",
    mainEntityOfPage: `${SITIO_URL}/guias/${guia.slug}`,
    publisher: { "@type": "Organization", name: "MO · Mi Odontólogo" },
  };

  return (
    <article>
      <nav aria-label="Ruta" className="mb-4 text-xs text-ink/50">
        <Link href="/guias" className="hover:text-ink">
          Guías para dentistas
        </Link>
      </nav>
      <h1 className="max-w-3xl text-3xl font-bold leading-tight text-ink sm:text-4xl">{guia.titulo}</h1>
      <p className="mt-3 text-xs text-ink/40">
        {guia.minutos} min de lectura · Actualizada en {guia.actualizado}
      </p>
      <p className="mt-5 max-w-2xl text-lg leading-relaxed text-ink/60">{guia.resumen}</p>

      <div className="mt-8">
        <Prosa bloques={guia.bloques} />
      </div>

      <p className="mt-10 max-w-2xl rounded-xl border border-edge/10 bg-surface px-4 py-3 text-xs leading-relaxed text-ink/50">{AVISO_GUIAS}</p>

      <section className="mt-12 rounded-2xl border border-edge/10 bg-surface p-6">
        <h2 className="text-lg font-semibold text-ink">Lleva todo esto en orden con MO</h2>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-ink/60">
          Expediente, agenda, recetas, presupuestos y pagos en una sola plataforma pensada para consultorios dentales.
        </p>
        <Link href="/que-es-mo" className="mt-4 inline-block rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-black transition-opacity hover:opacity-90">
          Conocer MO
        </Link>
      </section>

      <section className="mt-12">
        <h2 className="text-lg font-semibold text-ink">Más guías</h2>
        <ul className="mt-4 grid gap-3 sm:grid-cols-3">
          {otras.map((g) => (
            <li key={g.slug}>
              <Link
                href={`/guias/${g.slug}`}
                className="block h-full rounded-xl border border-edge/10 bg-surface p-4 text-sm font-medium leading-snug text-ink/80 transition-colors hover:border-accent/40"
              >
                {g.titulo}
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(datosEstructurados) }} />
    </article>
  );
}
