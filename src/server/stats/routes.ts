/*
  Anzeigenamen für das Dashboard. Die Routennamen sind die Schlüssel, die
  `withStats` beim Umschließen bekommt; sie sind stabil und stehen auch im
  JSON-Export. Eine neue Route ohne Eintrag erscheint mit ihrem Roh-Key —
  hässlich, aber nicht falsch.
*/

export const ROUTE_LABELS: Record<string, string> = {
  connections: "Verbindungssuche",
  departures: "Abfahrtsmonitor",
  stops: "Haltestellensuche",
  "stops/[id]/platforms": "Steige & Gleise",
  fares: "Fahrpreise",
  messages: "Meldungen",
  "map-pins": "Karte: Haltestellen",
  vehicles: "Fahrzeugpositionen",
  "trip-run": "Fahrzeugverlauf",
  push: "Push-Abo",
  "push/dispatch": "Meldungsversand",
  companion: "Fahrtbegleiter",
  "companion/dispatch": "Begleiter-Prüflauf",
  devices: "Geräte",
  "devices/[deviceId]": "Gerät ändern",
  statistik: "Dashboard",
};

export const LOCALE_LABELS: Record<string, string> = {
  de: "Deutsch",
  it: "Italienisch",
  en: "Englisch",
};
