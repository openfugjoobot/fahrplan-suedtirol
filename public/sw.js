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
