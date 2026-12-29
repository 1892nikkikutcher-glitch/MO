/* MO · service worker de las alertas. Va aparte del de «sin conexión» para que encender o apagar uno no afecte al otro.
 * No guarda nada ni intercepta peticiones: solo muestra el aviso y abre MO al tocarlo. */
self.addEventListener("push", (event) => {
  let datos = {};
  try {
    datos = event.data.json().data || {};
  } catch {
    // Aviso sin datos legibles: se muestra uno genérico (el navegador exige mostrar algo).
  }
  event.waitUntil(
    self.registration.showNotification(datos.titulo || "MO", {
      body: datos.cuerpo || "Hay un cambio en la agenda.",
      tag: datos.etiqueta,
      icon: "/icons/icon-192.png",
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((ventanas) => {
      const abierta = ventanas.find((v) => new URL(v.url).pathname === "/");
      return abierta ? abierta.focus() : self.clients.openWindow("/");
    })
  );
});
