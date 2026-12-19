import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Cormorant_Garamond } from "next/font/google";
import { ThemeProvider } from "@/context/ThemeContext";
import RegistroServiceWorker from "@/components/RegistroServiceWorker";

// Letra con serifa para los títulos y las cifras grandes del modo oscuro "premium" (ver globals.css).
const serifa = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-serifa",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://mo-ten-lime.vercel.app"),
  title: { default: "MO · Mi Odontólogo", template: "%s" },
  description:
    "MO (Mi Odontólogo): plataforma para consultorios dentales con expediente clínico, agenda, recetas, presupuestos y pagos en un solo lugar.",
  // Verificación de propiedad de Google AdSense. Solo identifica la cuenta: NO carga anuncios ni ningún script, así que
  // dentro de la app (datos de pacientes) no aparece nada de publicidad.
  other: { "google-adsense-account": "ca-pub-8931412003486254" },
  // Íconos de la app instalable (ver src/app/manifest.ts y public/icons).
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: "/icons/apple-touch-icon.png",
  },
};

// Sin esto, los navegadores móviles asumen un viewport de escritorio
// (~980px) y lo achican para que quepa — todo el diseño responsivo de
// Tailwind (sm:/md:/etc., calculado sobre el ancho real del dispositivo)
// queda desfasado como resultado. `width: "device-width"` le dice al
// navegador que use el ancho real del dispositivo como viewport.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Color de la barra del sistema cuando MO está instalada (el fondo oscuro de la app).
  themeColor: "#101820",
};

// Aplica el tema (data-theme en <html>) ANTES de que React hidrate, para
// que no haya un destello del tema por defecto al cargar — mismo mecanismo
// que usan librerías como next-themes. La clave "mo:tema" debe coincidir
// exactamente con CLAVE_TEMA en src/context/ThemeContext.tsx.
const scriptAntiDestello = `
(function () {
  try {
    var pref = localStorage.getItem("mo:tema");
    var tema =
      pref === "light" || pref === "dark"
        ? pref
        : window.matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light";
    document.documentElement.setAttribute("data-theme", tema);
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="es" suppressHydrationWarning className={serifa.variable}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: scriptAntiDestello }} />
      </head>
      <body>
        <ThemeProvider>{children}</ThemeProvider>
        <RegistroServiceWorker />
      </body>
    </html>
  );
}
