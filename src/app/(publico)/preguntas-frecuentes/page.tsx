import type { Metadata } from "next";
import { Titulo } from "@/components/publico/MarcoPublico";
import { PREGUNTAS_FRECUENTES } from "@/lib/contenidoPublico";

export const metadata: Metadata = {
  title: "Preguntas frecuentes sobre MO",
  description:
    "Respuestas sobre qué es MO, cómo protege los datos, el envío de recetas por WhatsApp, el expediente clínico, los precios y cómo empezar.",
  alternates: { canonical: "/preguntas-frecuentes" },
};

export default function PreguntasFrecuentes() {
  const datosEstructurados = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: PREGUNTAS_FRECUENTES.map((p) => ({
      "@type": "Question",
      name: p.pregunta,
      acceptedAnswer: { "@type": "Answer", text: p.respuesta },
    })),
  };

  return (
    <>
      <Titulo subtitulo="Lo que más nos preguntan los odontólogos antes de empezar.">Preguntas frecuentes</Titulo>
      <dl className="max-w-2xl divide-y divide-edge/10">
        {PREGUNTAS_FRECUENTES.map((p) => (
          <div key={p.pregunta} className="py-5 first:pt-0">
            <dt className="text-lg font-semibold text-ink">{p.pregunta}</dt>
            <dd className="mt-2 text-[15px] leading-relaxed text-ink/75">{p.respuesta}</dd>
          </div>
        ))}
      </dl>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(datosEstructurados) }} />
    </>
  );
}
