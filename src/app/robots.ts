import type { MetadataRoute } from "next";
import { SITIO_URL } from "@/lib/contenidoPublico";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/api/", "/recibo/", "/conecta/"] }],
    sitemap: `${SITIO_URL}/sitemap.xml`,
  };
}
