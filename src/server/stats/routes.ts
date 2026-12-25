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

/** Reihenfolge der Optionsgruppen im Dashboard (unbekannte kommen hinten). */
export const OPTION_GROUP_LABELS: Record<string, string> = {
  direction: "Abfahrt oder Ankunft",
  routeType: "Verbindungstyp",
  maxChanges: "Umstiege",
  walkingSpeed: "Gehtempo",
  modes: "Verkehrsmittel-Filter",
  barriere: "Barrierefreiheit",
  mitnahme: "Fahrradmitnahme",
  fernverkehr: "Fernverkehr",
  via: "Über eine Haltestelle",
  coord: "Umkreissuche",
  haltestellensuche: "Haltestellensuche (ohne Text)",
};

/** Gruppen, deren Wert nur „gesetzt“ bedeutet und als Ja/Nein erscheint. */
export const MARKER_GROUPS = new Set([
  "barriere",
  "mitnahme",
  "fernverkehr",
  "via",
  "coord",
  "haltestellensuche",
]);

export const MODE_LABELS: Record<string, string> = {
  train: "Zug",
  bus: "Bus",
  cable: "Seilbahn",
};

/** Werte, die als Kürzel gespeichert werden, und ihre Anzeige. */
export const OPTION_VALUE_LABELS: Record<string, string> = {
  arrival: "Ankunft",
  departure: "Abfahrt",
  standard: "Standard",
  leasttime: "Schnellste Verbindung",
  leastinterchange: "Wenigste Umstiege",
  leastwalking: "Wenigste Fußwege",
  direct: "Nur Direktverbindungen",
  normal: "Normal",
  slow: "Langsam",
  fast: "Schnell",
  "no-stairs": "Keine Treppen",
  "no-escalators": "Keine Rolltreppen",
  "no-elevators": "Keine Aufzüge",
  "low-platform": "Nur niedrige Bahnsteige",
  wheelchair: "Rollstuhl",
  bike: "Fahrrad",
  alle: "Alle (kein Filter)",
};

export const LOCALE_LABELS: Record<string, string> = {
  de: "Deutsch",
  it: "Italienisch",
  en: "Englisch",
};
