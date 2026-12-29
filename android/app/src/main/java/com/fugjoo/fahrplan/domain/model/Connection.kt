package com.fugjoo.fahrplan.domain.model

/**
 * Eine Meldung, die an einer Verbindung oder Etappe haengt (Sperre,
 * Ersatzverkehr, Baustelle).
 *
 * [html] kommt von EFA und ist auf dem Server bereits bereinigt
 * (`src/efa/sanitize.ts`). Es bleibt Fremdinhalt: gerendert wird nur die
 * erlaubte Teilmenge, nie in einer WebView.
 *
 * [url] steht im Web-Code (`src/domain/notice.ts`) und kann deshalb in einer
 * Antwort auftauchen, obwohl `contracts/openapi.yaml` das Feld nicht nennt —
 * Code ist dort die Wahrheit. Fehlt es, ist es `null`.
 */
data class Notice(
  /** EFA-Einordnung: `stopInfo`, `lineInfo` oder `tripInfo`. */
  val type: String? = null,
  val title: String,
  val subtitle: String? = null,
  val html: String = "",
  val url: String? = null,
)

/** Ein Halt am Anfang oder Ende einer Etappe. */
data class StopPoint(
  /** EFA-Haltestellen-ID (`ref.id`), z. B. "66000468". */
  val id: String? = null,
  val name: String,
  val platform: String? = null,
  /** Planzeit "HH:MM". */
  val planned: String? = null,
  /** Echtzeit "HH:MM" oder `null`. */
  val realtime: String? = null,
  /** Datum des Halts "YYYY-MM-DD". */
  val date: String? = null,
  val punctuality: Punctuality = Punctuality.Unknown,
  /** WGS84 "lon,lat" des Halts. */
  val coords: String? = null,
  /** Tarifzone des Halts, z. B. "apb:4001". */
  val tariffZone: String? = null,
  /** Die Fahrt faellt an diesem Halt aus. */
  val cancelled: Boolean = false,
)

/** Ein Halt im Verlauf einer Fahrt (Zwischenhalte einer Etappe). */
data class TripStop(
  val id: String? = null,
  val name: String,
  val place: String? = null,
  /** Planzeit "HH:MM" (Abfahrt, sonst Ankunft). */
  val time: String? = null,
  /** Verspaetung in Minuten; `null` heisst keine Prognose, nicht puenktlich. */
  val delayMin: Int? = null,
  /** Der Halt wird nicht bedient (EFA `NO_CALL_AT_STOP`). */
  val skipped: Boolean = false,
  val platform: String? = null,
  val coords: String? = null,
  val tariffZone: String? = null,
)

/** Eine Etappe: eine Fahrt mit einem Fahrzeug oder ein Fussweg. */
data class Leg(
  val notices: List<Notice> = emptyList(),
  val line: String,
  val product: String,
  /** EFA-Liniensymbol, z. B. "REG". */
  val symbol: String? = null,
  /** EFA-Liniencode (`mode.code`), z. B. "17" fuer Ersatzbus. */
  val code: String? = null,
  val destination: String,
  val durationMin: Int,
  val departure: StopPoint? = null,
  val arrival: StopPoint? = null,
  /** EFA `mode.diva.tripCode` — Kennung dieser Fahrt, z. B. fuer den Verlauf. */
  val tripKey: String? = null,
  /** EFA `mode.diva.stateless` — Linie samt Richtung und Fahrplanperiode. */
  val lineStateless: String? = null,
  val intermediateStops: List<TripStop> = emptyList(),
  /** Fahrspur "lon,lat lon,lat …", unveraendert aus EFA. */
  val path: String? = null,
  /** EFA-MOT-Liste dieser Etappe, z. B. "5" fuer Bus. */
  val mot: String? = null,
  /** EFA `mode.type`: 99 und 100 sind Fusswege. */
  val modeType: String? = null,
)

/**
 * Eine gefundene Verbindung.
 *
 * `raw` und `itdFare` fehlen bewusst: sie bleiben serverseitig fuer die
 * Fahrpreisabfrage und gehen nicht an Clients (`forDisplay` im Web,
 * `contracts/openapi.yaml`).
 */
data class Connection(
  val notices: List<Notice> = emptyList(),
  val depart: String? = null,
  val arrive: String? = null,
  /** Dauer als "HH:MM". */
  val duration: String,
  /** Fahrtwechsel; Fusswege zaehlen nicht. */
  val interchange: Int,
  val legs: List<Leg> = emptyList(),
)

/** EFA-Sitzung der Anfrage; nur fuer Folgeabfragen, nicht fuer die Anzeige. */
data class Session(val sessionId: String, val requestId: String)

/** Die Antwort der Verbindungssuche. */
data class ConnectionsResult(
  val origin: String? = null,
  val destination: String? = null,
  val connections: List<Connection> = emptyList(),
  /** Hinweise der Suche selbst, z. B. "keine Verbindung nach 23:00". */
  val warnings: List<String> = emptyList(),
  val session: Session? = null,
)
