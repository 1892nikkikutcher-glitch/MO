import type { MetadataRoute } from "next";
import { GUIAS, SITIO_URL } from "@/lib/contenidoPublico";

/** Solo las páginas públicas: la plataforma con sesión y las ligas privadas (recibos, invitaciones) no se listan. */
export default function sitemap(): MetadataRoute.Sitemap {
  const fijas = ["", "/que-es-mo", "/preguntas-frecuentes", "/guias", "/privacidad", "/terminos"];
  return [
    ...fijas.map((ruta) => ({ url: `${SITIO_URL}${ruta}` })),
    ...GUIAS.map((g) => ({ url: `${SITIO_URL}/guias/${g.slug}` })),
  ];
}
