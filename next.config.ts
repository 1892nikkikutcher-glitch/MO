const nextConfig = {
  // firebase-admin arrastra jwks-rsa -> jose (ESM puro); el bundler de
  // Next reescribe ese require() y provoca "ERR_REQUIRE_ESM" en runtime.
  // Al marcarlo externo, Next lo deja tal cual en node_modules y Node lo
  // resuelve solo, sin pasar por el bundler.
  serverExternalPackages: ["firebase-admin"],
  async headers() {
    return [
      {
        // El service worker del modo sin conexión: el navegador debe revisar si hay uno nuevo cada vez, nunca
        // usar una copia vieja del propio sw.js (si no, una corrección tardaría días en llegar).
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
      {
        // La página de invitación de MO Conecta lleva el token en la URL —
        // sin Referrer-Policy, reenviarlo a un recurso externo (o incluso a
        // otra página de MO) filtraría el token completo en el header
        // Referer de esa siguiente petición.
        source: "/conecta/invite/:token*",
        headers: [{ key: "Referrer-Policy", value: "no-referrer" }],
      },
      {
        // La liga del recibo de pago también lleva su token en la URL.
        source: "/recibo/:token*",
        headers: [
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      },
    ];
  },
};

export default nextConfig;
