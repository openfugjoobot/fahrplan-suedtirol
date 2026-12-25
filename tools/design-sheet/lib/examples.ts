/*
  Kuratierte Anzeigebeispiele für Zustände, die in den echten Fixtures fehlen:
  zwei Umstiege, ein Fußweg, ein Ausfall, ein fehlender Steig, ein langer Name.

  Das sind bewusst KEINE EFA-Antworten. Wo echte Daten existieren, kommen sie
  aus `fixtures.ts` und damit aus dem EFA-Mitschnitt.
*/
import type { Connection, Leg, StopPoint, TripStop } from "../../../src/domain/connection";
import type { TrafficMessage } from "../../../src/domain/message";
import type { Punctuality } from "../../../src/domain/punctuality";

function punctuality(delayMin: number | null): Punctuality {
  return delayMin === null ? { kind: "unknown" } : { kind: "known", delayMin };
}

function stop(
  name: string,
  planned: string | null,
  realtime: string | null,
  platform: string | null,
  delayMin: number | null,
  id = "66000000",
): StopPoint {
  return {
    id,
    name,
    platform,
    planned,
    realtime,
    date: "2026-10-18",
    punctuality: punctuality(delayMin),
    cancelled: false,
  };
}

function between(name: string, time: string, delayMin: number | null): TripStop {
  return { name, time, delayMin, platform: null };
}

function ride(args: {
  line: string;
  product: string;
  symbol?: string;
  mot: string;
  modeType?: string;
  destination: string;
  durationMin: number;
  departure: StopPoint;
  arrival: StopPoint;
  intermediateStops?: TripStop[];
}): Leg {
  return {
    line: args.line,
    product: args.product,
    symbol: args.symbol,
    mot: args.mot,
    modeType: args.modeType,
    destination: args.destination,
    durationMin: args.durationMin,
    departure: args.departure,
    arrival: args.arrival,
    intermediateStops: args.intermediateStops ?? [],
    tripKey: "example-trip",
    lineStateless: "example-line",
  };
}

/**
 * Mals → Innichen: Bus, Zug, Fußweg, Bus. Zwei Umstiege, ein Fußweg, eine
 * Etappe ohne Echtzeit und ein Steig ohne Namen. Genau die Fälle, für die es
 * in der App eigene Regeln gibt.
 */
export const JOURNEY: Connection = {
  depart: "10:12",
  arrive: "13:40",
  duration: "03:21",
  interchange: 2,
  notices: [
    {
      type: "lineInfo",
      title: "Bauarbeiten zwischen Schlanders und Laas",
      subtitle: "Linie 201",
      html: "<p>Die Haltestelle <b>Laas, Bahnhof</b> wird bis 30. November nicht bedient.</p>",
    },
  ],
  legs: [
    ride({
      line: "201",
      product: "Bus",
      mot: "5",
      destination: "Meran",
      durationMin: 53,
      departure: stop("Mals, Bahnhof", "10:12", "10:14", "1", 2, "66000100"),
      arrival: stop("Meran, Bahnhof", "11:05", "11:05", "2", 0, "66000210"),
      intermediateStops: [
        between("Laatsch, Dorf", "10:24", 2),
        between("Glurns, Tauferer Tor", "10:31", 2),
        between("Schlanders, Bahnhof", "10:47", 3),
        between("Latsch, Bahnhof", "10:56", 1),
      ],
    }),
    ride({
      line: "16135",
      product: "Regionalzug",
      symbol: "REG",
      mot: "0",
      destination: "Bozen",
      durationMin: 32,
      departure: stop("Meran, Bahnhof", "11:12", "11:12", "3", 0, "66000210"),
      arrival: stop("Bozen, Bahnhof", "11:44", "11:44", "2", 0, "66000468"),
      intermediateStops: [
        between("Lana, Bahnhof", "11:22", 0),
        between("Terlan, Bahnhof", "11:31", 0),
      ],
    }),
    ride({
      line: "",
      product: "",
      modeType: "99",
      destination: "Umstieg",
      durationMin: 6,
      departure: stop("Bozen, Bahnhof", "11:44", null, null, null),
      arrival: stop("Bozen, Busbahnhof", "11:50", null, null, null),
      intermediateStops: [],
    }),
    ride({
      line: "442",
      product: "Bus",
      mot: "5",
      destination: "Innichen",
      durationMin: 110,
      departure: stop("Bozen, Busbahnhof", "11:55", null, "C", null, "66000500"),
      arrival: stop("Innichen, Bahnhof", "13:40", null, null, null, "66000600"),
      intermediateStops: [
        between("Brixen, Bahnhof", "12:25", null),
        between("Bruneck, Bahnhof", "12:58", null),
        between("Toblach, Bahnhof", "13:22", null),
      ],
    }),
  ],
};

/** Eine lange Haltestellenkette für den Überlauf-Test der Zeile. */
export const LONG_NAME_CONNECTION: Connection = {
  depart: "07:05",
  arrive: "08:01",
  duration: "00:56",
  interchange: 0,
  legs: [
    ride({
      line: "N 250",
      product: "Ersatzbus",
      mot: "5",
      modeType: "17",
      destination: "Bahnhof Bozen",
      durationMin: 56,
      departure: stop("Deutschnofen, Maria Weißenstein, Wanderparkplatz", "07:05", "07:07", null, 2),
      arrival: stop("Bozen, Bahnhof Bozen, Bussteig A", "08:01", "08:01", "A", 0),
      intermediateStops: [
        between("Petersberg, Kirche", "07:18", 2),
        between("Eggental, Spergolaia", "07:32", 3),
        between("Blumau, Bahnhof", "07:46", 1),
      ],
    }),
  ],
};

export const EXAMPLE_MESSAGE: TrafficMessage = {
  id: "example-1",
  type: "lineInfo",
  subject: "Bauarbeiten zwischen Schlanders und Laas",
  title: "Linie 201: Haltestelle Laas nicht bedient",
  html:
    "<p>Wegen Bauarbeiten wird die Haltestelle <b>Laas, Bahnhof</b> bis 30. November nicht bedient. " +
    "Die Ersatzhaltestelle liegt in der <b>Göflaner Straße</b>.</p>" +
    "<ul><li>Bus 201 fährt über Laas, Dorf.</li><li>Der Anschluss in Meran bleibt bestehen.</li></ul>" +
    "<p>Stand: 18.10.2026</p>",
  priority: "high",
  provider: "STA",
  lines: ["201"],
  validFrom: "2026-10-18",
  validTo: "2026-11-30",
};
