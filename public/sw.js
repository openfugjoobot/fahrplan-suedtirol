/*
  Service Worker — bewusst minimal.

  Zwei Gruende, warum es ihn ueberhaupt gibt: ohne einen Service Worker mit
  `fetch`-Handler bietet Chrome die App nicht zur Installation an
  (`beforeinstallprompt` feuert nicht). Und ein leerer Handler ist sicherer als
  einer mit Cache: Next liefert gehashte Dateinamen, aber auch HTML — ein
  selbstgebauter Cache wuerde frueher oder spaeter eine alte Seite zeigen.
  Deshalb: nichts abfangen, alles durchlassen. Kein Offline-Betrieb.
*/
self.addEventListener("install", () => {
  // Sofort aktiv werden: es gibt nichts zwischenzuspeichern.
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", () => {
  // Absichtlich leer: der Browser holt alles wie ohne Service Worker.
});

/*
  Push-Meldungen: Auch bei geschlossener App weckt der Browser den Worker und
  zeigt die Benachrichtigung des Servers an. Ein Tipp oeffnet die App direkt
  beim Meldungs-Sheet — gibt es schon ein App-Fenster, wird es fokussiert und
  bekommt eine Nachricht, statt neu zu laden.
*/
self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : "" };
  }
  const title = typeof data.title === "string" && data.title ? data.title : "fahrplan·südtirol";
  const url = typeof data.url === "string" ? data.url : "/";
  /*
    Fahrtbegleiter-Ereignisse (Anschluss, Ausfall, Ankunft) sind die einzigen,
    die vibrieren sollen — Verkehrsmeldungen bleiben beim Systemstandard
    (Wunsch 18.12.). Die URL ist der einzige Marker, den der Server mitschickt:
    `companionText` haengt `?companion=1` an.
  */
  const companion = url.includes("companion=1");
  event.waitUntil(
    self.registration.showNotification(title, {
      body: typeof data.body === "string" ? data.body : "",
      /*
        `icon` ist das grosse Bild der Benachrichtigung, `badge` das kleine
        Symbol in der Statusleiste. Android faerbt das Badge ein und nutzt nur
        die Alpha-Flaeche — deshalb eine eigene, einfarbige Datei statt des
        farbigen App-Icons (das erschien dort als weisser Fleck).
      */
      icon: "/icon-any-512.png",
      badge: "/badge-96.png",
      /*
        `tag` = Ereignisschluessel: Client und Server melden dasselbe Ereignis,
        das Geraet zeigt es einmal. Bewusst KEIN `renotify` — sonst wuerde die
        zweite Meldung denselben Eintrag erneut mit Ton zeigen.
      */
      tag: typeof data.tag === "string" ? data.tag : undefined,
      /* Nur Android (Chrome/Firefox) versteht `vibrate`; iOS und Desktop
         ignorieren es. Ein stiller Channel schlaegt das Muster trotzdem. */
      vibrate: companion ? [120, 60, 120] : undefined,
      data: { url },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || "/", self.location.origin).href;
  // Fahrtbegleiter oeffnet seine Details, Meldungen das Meldungs-Sheet.
  const companion = target.includes("companion=1");
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const appWindow = windows.find((client) => {
        try {
          const path = new URL(client.url).pathname;
          return /\/(de\/fahrplan|it\/orari|en\/timetable)(\/|$)/.test(path);
        } catch {
          return false;
        }
      });
      if (appWindow) {
        await appWindow.focus();
        appWindow.postMessage({
          type: companion ? "push-open-companion" : "push-open-messages",
        });
        return;
      }
      await self.clients.openWindow(target);
    })(),
  );
});
