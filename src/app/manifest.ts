import type { MetadataRoute } from "next";

/** Manifest de la app instalable (PWA). Con esto, en Android (Chrome) MO se
 * puede instalar en la pantalla de inicio, abre a pantalla completa y el
 * navegador le concede almacenamiento persistente: lo guardado para el modo
 * sin conexión no se borra solo. `start_url` es "/" porque MO es una sola
 * página (login + Dashboard) — es justo lo que el service worker deja
 * guardado para abrir sin internet (ver scripts/sw-plantilla.js). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "MO · Mi Odontólogo",
    short_name: "MO",
    description: "Expediente clínico, agenda, presupuestos y pagos de tu consultorio dental.",
    lang: "es-MX",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#101820",
    theme_color: "#101820",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
