"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocale, useT } from "@/i18n/provider";
import { requestMessagePushOnStart } from "@/lib/messagePush";
import { STORAGE_KEYS, getStoredItem } from "@/lib/storageKeys";
import type { Connection } from "@/domain/connection";
import type { Stop } from "@/domain/stop";
import type { Departure } from "@/domain/departure";
import type { SearchFormValue } from "@/components/search/SearchSheet";
import { useConnectionSearch } from "@/hooks/useConnections";

/**
 * Ein Tipp, der das Listen-Sheet gerade aufgezogen hat, gilt dem Sheet — nicht
 * der Zeile darunter. Das Fenster muss kurz sein: der Klick kommt wenige
 * Millisekunden nach dem Aufziehen, der naechste bewusste Tipp liegt weit
 * darueber.
 *
 * Warum ueberhaupt eine Uhr? React verarbeitet das Aufziehen in der
 * Capture-Phase und flusht es, bevor der Klick-Handler der Zeile laeuft.
 * Beim Klick ist der Zustand also schon „offen" — ein Blick auf den Zustand
 * kann den urspruenglichen Tipp nicht mehr von einem zweiten unterscheiden.
 */
/*
  700 statt 350 ms: Unter Last (voller E2E-Lauf, langsamer Dev-Server) kam der
  Pointerdown des Oeffnungs-Tipps erst nach ueber 350 ms beim frisch
  eingehaengten Blatt an — dann zog es sich selbst auf `full`, und der Test
  „Verlauf oeffnet auf peek" kippte. Ein bewusster zweiter Tipp liegt deutlich
  spaeter; die Grenze ist nur gegen den EINEN Tipp gedacht.
*/
export const TAP_RAISE_GRACE_MS = 700;

/** Wahr, wenn der Tipp nur das Sheet aufgezogen hat (dann: Zeile ignorieren). */
export function tapOnlyRaisedSheet(raisedAt: number, now: number): boolean {
  return raisedAt > 0 && now - raisedAt < TAP_RAISE_GRACE_MS;
}

/**
 * Ein Standort-Fix dieser Guete gilt als aktuell: der naechste Tipp auf den
 * Ortungs-Knopf verwendet ihn direkt, statt GPS erneut zu starten. Laenger
 * zurueckliegende Fixes werden immer neu ermittelt (gemeldet 02.12.).
 */
const LOCATION_FRESH_MS = 10_000;

/**
 * Datum/Zeit für eine Abfrage festlegen. Leere Werte heißen „jetzt" — die
 * Suchmaske hält im Live-Betrieb bewusst nichts fest, damit der minütliche
 * Tick nicht jeden Query-Schlüssel ändert.
 */
function resolveWhen(date: string, time: string): { date: string; time: string } {
  const now = localNow();
  return {
    date: (date || now.date).replaceAll("-", ""),
    time: (time || now.time).replace(":", ""),
  };
}

import { useDepartures } from "@/hooks/useDepartures";
import { sortDepartures } from "@/components/departures/departureView";
import { appendUnique } from "@/components/results/appendUnique";
import { PAGE_MINUTES, shiftDateTime } from "@/lib/shiftDateTime";
import { SHEET_MOTION_MS, sheetInsetFor, type SheetSnap } from "@/lib/sheetGeometry";
import { localNow } from "@/lib/zone";

/** Fokus vom Eingabefeld nehmen — schließt mobil die Tastatur. */
function blurActive(): void {
  if (typeof document === "undefined") return;
  const active = document.activeElement as HTMLElement | null;
  if (active && typeof active.blur === "function") active.blur();
}

/**
 * Zustand und Abläufe der Suchansicht: Formular, Treffer, Paging, Abfahrten
 * im Umkreis, Sheet-Stufen. Die Darstellung liegt in `TimetableApp`.
 */
export function useSearchView() {
  const t = useT();
  const locale = useLocale();
  const [form, setForm] = useState<SearchFormValue | null>(null);
  /**
   * Zwei Zustände mit Absicht: `active` ist die Verbindung, die auf der Karte
   * liegt (Tipp auf eine Zeile), `selected` die, deren Details offen sind
   * (Tipp auf den Griff rechts). Karte und Detail dürfen auseinanderlaufen.
   */
  const [active, setActive] = useState<{ connection: Connection; index: number } | null>(null);
  /**
   * Abfahrt, deren Fahrzeugverlauf offen ist. Getrennt von `selected`
   * (Verbindung) — beide schliessen sich aus, es ist derselbe Platz im Sheet.
   */
  const [selectedDeparture, setSelectedDeparture] = useState<Departure | null>(null);
  const [selected, setSelected] = useState<{ connection: Connection; index: number } | null>(null);
  /**
   * Etappe, auf die die Karte gerade schaut (Index in `selected.connection.legs`).
   * `null` = ganze Route. Wird beim Tipp auf eine Etappe gesetzt und beim
   * Wechsel der Verbindung wieder geleert, damit die neue Route ganz erscheint.
   */
  const [focusedLegIndex, setFocusedLegIndex] = useState<number | null>(null);
  const [showResult, setShowResult] = useState(false);
  // Beim Start/Neuladen offen; zugeklappt wird sie nach einer Abfrage
  // oder per Kartenklick.
  /*
    Suchmaske startet ZUGEKLAPPT (Wunsch 31.10.): beim ersten Bild soll die
    Karte im Vordergrund stehen, nicht ein Formular. Vorher stand sie kurz offen
    und klappte erst zu, wenn die Haltestellen in der Naehe eintrafen — ein
    sichtbares Springen.

    Bewusst die Ausnahme: wer ueber einen Deep-Link kommt (`?stop=`,
    `?from=&to=`), will die Maske nicht — der Effekt unten oeffnet sie fuer
    die Start-Umkreissuche wieder, wenn keine Haltestelle gewaehlt ist.
  */
  const [searchCompact, setSearchCompact] = useState(true);
  /*
    Welches Feld zuletzt beruehrt wurde (Wunsch 31.10.): der Kartenpunkt landet
    dort. Vorher ging er immer an „Start", auch wenn man gerade das Ziel
    gesetzt hatte.

    Startwert „from": beim ersten Kartenpunkt ist Start das sinnvolle Feld.
  */
  const [aktivesFeld, setAktivesFeld] = useState<"start" | "target">("start");
  const merkeFeld = useCallback((feld: "start" | "target") => setAktivesFeld(feld), []);
  // Sheets starten immer klein (peek). Aufgezogen wird bewusst: Tipp oder
  // Griff — nicht automatisch, sonst verdeckt das Sheet die Karte.
  const [listSnap, setListSnap] = useState<SheetSnap>("peek");
  const [detailSnap, setDetailSnap] = useState<SheetSnap>("peek");
  const [sheetInset, setSheetInset] = useState(0);
  /** Wann ein Tipp das Listen-Sheet aufgezogen hat (siehe `tapOnlyRaisedSheet`). */
  const raisedAtRef = useRef(0);

  /**
   * Noch laufende Nachmessung. Ohne diesen Griff blieb der alte Timer stehen:
   * wer in den 300 ms zweimal umschaltet (Liste auf, Detail auf), bekam 300 ms
   * nach dem ERSTEN Umschalten ein Inset, das zur schon veralteten Stufe
   * gehörte — die Route zentrierte dann auf dem falschen Streifen.
   */
  const insetTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(insetTimer.current), []);

  /**
   * Karten-Inset setzen und nach der Sheet-Animation nachmessen: die Höhe
   * animiert (`--motion-slow`, 320 ms), direkt nach dem Umschalten wäre die
   * Messung noch alt. Vorher stand hier hart 300 — also 20 ms VOR dem Ende der
   * Animation, und die Karte rechnete ein Zwischenbild als Endstand.
   */
  const applySheetInset = useCallback((snap: SheetSnap) => {
    window.clearTimeout(insetTimer.current);
    /*
      Nicht EINE Messung nach fester Zeit: die Höhe animiert 200 ms, und eine
      Messung bei 240 ms traf gelegentlich noch ein Zwischenbild. Dann passte
      die Kamera die Route auf einen Rand ein, den es nicht mehr gab — die
      Route hing sichtbar zu hoch und wurde nie nachgezogen (gemessen 12.12.).
      Deshalb messen, bis zwei Werte in Folge gleich bleiben.
    */
    let letzte = -1;
    let vorher: number | null = null;
    let stabil = 0;
    let versuche = 0;
    const messen = () => {
      const wert = sheetInsetFor(snap);
      if (wert !== letzte) {
        letzte = wert;
        setSheetInset(wert);
      }
      stabil = vorher != null && Math.abs(wert - vorher) <= 1 ? stabil + 1 : 0;
      vorher = wert;
      if (stabil >= 2 || versuche >= 14) return;
      versuche += 1;
      insetTimer.current = window.setTimeout(messen, 60);
    };
    messen();
  }, []);

  /**
   * Klein aufgehen, ohne dass jemand es nachtraeglich wieder gross macht.
   *
   * Gemeldet: „mein Standort, Kartenpunkt, in der Naehe sollten auf peek
   * starten — tun sie aber nicht." Ursache waren zwei Effekte, die die Stufe
   * NACH diesen Pfaden noch einmal setzten: der Fahrten-Effekt
   * (`showStartupNearby`) und der Abfahrts-Effekt (`departuresMode`). Beide
   * schauten nur auf „Start gesetzt, Ziel leer" — und jeder Kartenpunkt ist
   * genau das. Sie sind jetzt auf das Abfahrts-SHEET festgelegt; hier wird
   * ausserdem die Stufe nach der Einblend-Animation noch einmal gesetzt, weil
   * die Hoehe dann erst wirklich gemessen ist.
   */
  const settlePeek = useCallback(() => {
    setListSnap("peek");
    setDetailSnap("peek");
    applySheetInset("peek");
    window.setTimeout(() => {
      setListSnap("peek");
      applySheetInset("peek");
    }, SHEET_MOTION_MS + 60);
  }, [applySheetInset]);

  const [extra, setExtra] = useState<Connection[]>([]);
  const [locating, setLocating] = useState<"start" | "target" | null>(null);
  /**
   * Ein laufender Ortungsvorgang. Der `locating`-State taugt als Sperre
   * nicht: beide Felder haben einen Knopf, und im async-Rumpf ist der State
   * aus dem Closure veraltet. Beim Doppeltipp liefen sonst zwei Abfragen.
   */
  const locatingRef = useRef(false);
  /**
   * Noch laufende Positionsabfrage. Start-Effekt und Ortungs-Knopf teilen sie
   * sich: zwei parallele `getCurrentPosition`-Aufrufe — etwa waehrend der
   * Berechtigungsdialog noch offen ist — laufen auf manchen Geraeten in
   * einen Timeout (Code 3).
   */
  const positionRef = useRef<Promise<GeolocationPosition | null> | null>(null);
  /**
   * Letzter bekannter eigener Standort ("lon,lat"). Speist den pulsierenden
   * Punkt auf der Karte — gesetzt beim Start (wenn GPS schon freigegeben ist)
   * und beim Ortungs-Knopf der Suchmaske.
   */
  const [myLocation, setMyLocation] = useState<string | null>(null);
  /*
    „In der Naehe" beim Start: einmal beim Mount gelesen. Eine spaetere
    Aenderung in den Einstellungen gilt bewusst erst beim naechsten Start.
  */
  const startupNearbyAtStart = useRef(getStoredItem(STORAGE_KEYS.nearbyOnStart) !== "0");
  /**
   * Wann `myLocation` ermittelt wurde. Ein frischer Fix (< 10 s) wird beim
   * naechsten Tipp wiederverwendet — dann liefert der Browser ohnehin fast
   * dieselbe Koordinate, und ein Doppeltipp startet kein zweites GPS.
   */
  const myLocationAtRef = useRef(0);
  /**
   * Frische Ortung fehlgeschlagen (Timeout, Berechtigung entzogen). Die Maske
   * zeigt das als kurze Meldung — vorher tat der Knopf stumm nichts.
   */
  const [locationError, setLocationError] = useState(false);
  /**
   * Punkt, auf den die Karte schaut. Nur beim ERSTEN Fix und beim
   * Ortungs-Knopf gesetzt — die Karte soll nicht jedem GPS-Update folgen.
   */
  const [focusMyLocation, setFocusMyLocation] = useState<string | null>(null);
  /**
   * Laeuft schon eine Verbindungssuche? Dann gehoert die Kamera der Route, und
   * der Startfix darf nicht mehr zentrieren. Als Ref, weil der
   * Ortungs-Effekt nur einmal laeuft und den aktuellen Wert sehen muss.
   */

  /**
   * Fokuspunkt verbraucht: die Karte ist dorthin gezogen, der Wert wird
   * geloescht. Sonst zoege der naechste Render die Karte erneut dorthin — das
   * war der Sprung zum eigenen Standort, wenn beide Felder geleert wurden.
   */
  const consumeFocusMyLocation = useCallback(() => setFocusMyLocation(null), []);
  /** X in der Start-Umkreisliste: nicht wieder aufblenden. */
  const [startupNearbyClosed, setStartupNearbyClosed] = useState(false);
  /**
   * Zuletzt getippter Kartenpunkt. Anders als `myLocation` (GPS) muss er beim
   * Wechsel auf eine Haltestelle geloescht werden — sonst gilt sein Fokus
   * weiter und die Kamera springt zurueck, sobald der neue Fokus verbraucht
   * ist (gemeldet 28.10.). Der Punkt steht auch in `form.from`, dort aber als
   * Ort; hier ist es die Karten-Anweisung.
   */
  const [mapPoint, setMapPoint] = useState<string | null>(null);
  /**
   * Der Nutzer hat inzwischen selbst gesucht/eingegeben. Dann wird die
   * Start-Ortung abgebrochen: sie darf die Karte nicht mehr auf den eigenen
   * Standort ziehen, während schon eine Verbindung dasteht.
   */
  const userActedRef = useRef(false);
  const shiftMinutes = useRef(0);

  const search = useConnectionSearch();

  /*
    Auto-Reload der Abfahrtsliste (Schalter im Kopf des Abfahrtsfensters).
    Standard AN: die Liste folgt alle 30 s. Aus heißt wirklich aus — dann
    unterbleibt das Intervall im Query-Hook.
  */
  const [autoReload, setAutoReload] = useState(true);

  // Nur Start gewählt: Abfahrten. Bei gesuchter Haltestelle genau diese,
  // bei Adresse/Straße/POI die Haltestellen im Umkreis der Koordinate.
  const start = form?.from ?? null;
  const isStopPick = Boolean(start) && (!start?.kind || start.kind === "stop");
  const nearby = useDepartures(
    isStopPick ? start?.id ?? null : null,
    isStopPick ? null : start?.coords ?? null,
    500,
    // Eine gewählte Haltestelle: mehr Abfahrten (bis 50 laut API).
    isStopPick ? 50 : 60,
    // „Ankunft" aktiv: EFA liefert dann `arrivalList` statt `departureList`.
    Boolean(form?.arrival),
    /*
      Derselbe Filter und dieselbe Zeit wie bei den Verbindungen: schaltet man
      „Bus" aus, verschwinden auch die Bus-Abfahrten. Die Maske schickt nach
      jeder Änderung eine neue Abfrage (Trigger), der React-Query-Key enthält
      die Werte.
    */
    {
      modes: form?.options?.modes,
      date: form?.date ? form.date.replace(/-/g, "") : undefined,
      time: form?.time ? form.time : undefined,
    },
    autoReload,
  );
  /*
    Beim Start: Abfahrten in der Nähe des eigenen Standorts — **ohne** die
    Suchmaske zu füllen. Läuft parallel zur Formular-Abfrage; sichtbar ist
    immer nur eine: hat das Formular etwas, gewinnt es.
  */
  const startupNearby = useDepartures(null, myLocation, 500, 60, false, {}, autoReload);
  // Kein Start/Ziel gesetzt (ein leeres Formular-Objekt reicht schon als „gesetzt“).
  // X heisst auch hier zu: die Start-Umkreisliste bleibt geschlossen.
  const showStartupNearby =
    startupNearbyAtStart.current &&
    Boolean(myLocation) &&
    !form?.from &&
    !form?.to &&
    !startupNearbyClosed;

  /** Gerade sichtbare Abfahrts-Quelle (Formular oder Start-Umkreis). */
  const nearbySource = showStartupNearby ? startupNearby : nearby;
  /** Letzte erfolgreiche Abfahrts-Antwort: Zeitstempel für „vor X s aktualisiert“. */
  const nearbyUpdatedAt = nearbySource.dataUpdatedAt || null;
  /** Neu laden der Abfahrten (Aktualisieren-Knopf im Kopf der Liste). */
  const refetchNearby = nearbySource.refetch;

  /*
    Schalter „Automatisch aktualisieren". Das Intervall sitzt im Query-Hook
    (useDepartures) und folgt `autoReload`.
    Einschalten lädt SOFORT einmal nach: sonst passiert bis zum nächsten
    30-s-Takt scheinbar nichts (Ivan: „aktiviere wieder, aber es lädt nicht").
  */
  const changeAutoReload = useCallback(
    (value: boolean) => {
      setAutoReload(value);
      if (value) void nearbySource.refetch();
    },
    [nearbySource],
  );
  const nearbyDepartures = useMemo(
    () => (nearbySource.data ? sortDepartures(nearbySource.data.departures) : []),
    [nearbySource.data],
  );

  // Abfahrtsmodus: Start gesetzt, Ziel leer.
  const departuresMode = Boolean(form?.from) && !form?.to;
  /*
    „Direktverbindung" (maxChanges = 0) heisst wirklich nur direkte Fahrten:
    EFA liefert bei `maxChanges=0` trotzdem Umstiege mit (gegen die API
    geprueft 17.12.: 5 Treffer, zwei davon mit 1 Umstieg). Deshalb hier
    nachfiltern — die Auswahl soll halten, was sie verspricht.
  */
  const nurDirekt = form?.options?.maxChanges === 0;
  const base = (search.data?.connections ?? []).filter(
    (connection) => !nurDirekt || connection.interchange === 0,
  );
  const connections = extra.length ? appendUnique(base, extra) : base;

  const runSearch = useCallback(
    /*
      `still`: Liste bleibt klein (peek). Fuer Kartenpunkt und Standort —
      dort ist die Suche ein Einstieg, kein fertiges Ergebnis.
    */
    (value: SearchFormValue, still = false) => {
      if (!value.from || !value.to) return;
      // Auch eine Suche ohne Tippen (Verlauf, Tausch) beendet die Start-Ortung.
      userActedRef.current = true;
      /*
        Und den Kartenpunkt-Fokus: er stand noch auf dem zuletzt getippten
        Punkt und holte die Karte nach der Suche wieder dorthin, statt die
        Route einzupassen (gemeldet 28.10.).
      */
      setMapPoint(null);
      blurActive();
      setShowResult(true);
      setSelected(null);
      setActive(null);
      /*
        Auch der Fahrzeugverlauf weicht: er gehoert zur alten Abfrage. Ohne das
        blieb die Perlenkette nach einer neuen Suche stehen und stand neben
        Ergebnissen, die nichts mit ihr zu tun hatten.
      */
      setSelectedDeparture(null);
      /*
        Nach einer Suche: Maske zu, Liste GANZ auf. Die Ergebnisse sind der
        Grund für die Suche — man will sie sehen, nicht erst antippen.
        Sobald eine Verbindung gewählt wird, geht die Liste auf peek zurück.
      */
      setSearchCompact(true);
      setListSnap(still ? "peek" : "full");
      setDetailSnap("peek");
      applySheetInset(still ? "peek" : "full");
      // (onTriggered setzt dieselbe Stufe — beide Wege sollen gleich aussehen.)
      setExtra([]);
      shiftMinutes.current = 0;
      const when = resolveWhen(value.date, value.time);
      search.mutate({
        from: value.from.id,
        to: value.to.id,
        via: value.via?.id ?? null,
        date: when.date,
        time: when.time,
        arrival: value.arrival,
        options: value.options,
      });
    },
    [search, applySheetInset],
  );

  /**
   * Früher/Später ohne EFA-Session: neue Suche mit verschobener Abfahrtszeit
   * (siehe PAGE_MINUTES in lib/shiftDateTime — eine Stunde pro Seite).
   */
  const goPage = useCallback(
    (direction: "prev" | "next") => {
      const current = form;
      if (!current?.from || !current.to) return;

      /*
        Gesamtverschiebung ab der Suchzeit rechnen — Datum mit, sonst bliebe
        eine Abfrage um 23:50 auf dem alten Tag stehen und EFA lieferte die
        schon gezeigten Verbindungen noch einmal („Später" tat dann nichts).
      */
      shiftMinutes.current += direction === "next" ? PAGE_MINUTES : -PAGE_MINUTES;
      // Live-Modus: form hält keine Uhrzeit — dann von „jetzt" aus rechnen.
      const baseDate = current.date || localNow().date;
      const baseTime = current.time || localNow().time;
      const shifted = shiftDateTime(baseDate, baseTime, shiftMinutes.current);

      /*
        Liste leeren: die neue Seite ersetzt die alte. Vorher blieben die alten
        Zeilen stehen, während der neue Treffer (der erste der nächsten Seite)
        angehängt wurde — die Liste sah unverändert aus.
      */
      setExtra([]);
      setSelected(null);
      setActive(null);
      search.mutate(
        {
          from: current.from.id,
          to: current.to.id,
          via: current.via?.id ?? null,
          date: shifted.date.replaceAll("-", ""),
          time: shifted.time.replace(":", ""),
          arrival: current.arrival,
          options: current.options,
        },
        {
          onSuccess: (result) => {
            setExtra(result.connections);
          },
        },
      );
    },
    [form, search],
  );

  /**
   * Formular geändert (Maske, Karte, Verlauf): Auswahl verwerfen, Modus prüfen.
   * Start und Ziel gesetzt: das Sheet öffnet sofort und zeigt die Skizzenkarte,
   * bis die Verbindungen da sind — nicht erst, wenn die Antwort eintrifft.
   */
  const changeForm = useCallback((value: SearchFormValue) => {
    // Eingabe in der Maske: Start-Ortung abbrechen (siehe Ortungs-Effekt unten).
    if (value.from || value.to) {
      userActedRef.current = true;
      // „In der Naehe" gehoert zum App-Start, nicht zu jeder geleerten Maske.
      setStartupNearbyClosed(true);
    }
    const hadTarget = Boolean(form?.to);
    setForm(value);
    setSelected(null);
    setActive(null);
    setShowResult(Boolean(value.to) || (value.to === null && Boolean(value.from)));

    /*
      Ziel gelöscht: die Route gehört zur alten Abfrage und wäre gelogen.
      Weg damit — die Karte zeigt dann wieder die Abfahrts-Haltestelle
      (Abfahrtsmodus), zentriert und näher herangezoomt.
    */
    if (hadTarget && !value.to) {
      setExtra([]);
      search.reset();
      setListSnap("peek");
      setDetailSnap("peek");
      applySheetInset("peek");
    }
  }, [form?.to, search, applySheetInset]);

  /**
   * Abfahrtsmodus: die Haltestelle wurde selbst gewaehlt (Suchfeld, Verlauf,
   * Popover) — dann zeigt das Abfahrts-SHEET gleich mehrere Abfahrten.
   *
   * Bewusst nur das Detail-/Abfahrtsblatt, NICHT die Liste: Standort und
   * Kartenpunkt setzen dasselbe Formular („Start gesetzt, Ziel leer") und
   * sollen klein bleiben. Vorher zog dieser Effekt die Liste danach wieder
   * ganz auf — deshalb starteten „in der Naehe" und „Kartenpunkt" nie auf peek
   * (gemeldet am 28.10.).
   */
  useEffect(() => {
    const bewusst = Boolean(form?.from) && !form?.to; // Haltestelle selbst gewählt
    if (!bewusst) {
      /*
        Start der Seite (GPS-Umkreis): klein unten (peek) — die Karte bleibt
        der Hauptteil, die Liste ist nur ein Streifen.
      */
      if (showStartupNearby) {
        setListSnap("peek");
        applySheetInset("peek");
      }
      return;
    }
    /*
      Beim Start braucht das Abfahrtsblatt Luft: es liegt ueber der Liste, ein
      voll aufgezogenes Blatt verschluckte sie komplett. Erst ein Tipp auf den
      Griff oder in den Inhalt zieht es auf „ganz".
    */
    setDetailSnap("peek");
    // Nur beim Wechsel in den Modus, nicht bei jedem Rerender.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [Boolean(form?.from) && !form?.to, showStartupNearby]);

  /**
   * Abfahrtszeile angetippt: Fahrzeugverlauf zeigen.
   *
   * Mobil auf `peek` — wie das Verbindungsdetail. Beide teilen sich dieselbe
   * Flaeche; vorher oeffnete der Verlauf ganz und das Verbindungsdetail halb,
   * je nachdem, was man angetippt hatte.
   */
  const selectDeparture = useCallback((departure: Departure) => {
    // Nur das Aufziehen: die Zeile war nicht gemeint.
    if (tapOnlyRaisedSheet(raisedAtRef.current, Date.now())) return;
    // Marker setzen: der Tipp oeffnet den Verlauf, er darf ihn nicht aufziehen.
    raisedAtRef.current = Date.now();
    setSelected(null);
    setActive(null);
    setSelectedDeparture(departure);
    setDetailSnap("peek");
    setListSnap("peek");
    applySheetInset("peek");
  }, [applySheetInset]);

  /** Zurueck aus dem Fahrzeugverlauf: Liste wieder zeigen. */
  const closeDeparture = useCallback(() => {
    setSelectedDeparture(null);
    setDetailSnap("peek");
    setListSnap("full");
    applySheetInset("full");
  }, [applySheetInset]);

  /**
   * Etappe angetippt: Detail auf "peek" (Karte frei) und Karte auf genau diese
   * Etappe zoomen. Wiederholtes Antippen derselben Etappe hebt die Auswahl
   * wieder auf — dann passt die Karte wieder die ganze Route ein.
   */
  const focusLeg = useCallback((legIndex: number) => {
    /*
      Soll (30.10.): Etappe antippen -> Blatt klappt auf `full`, die Etappe
      wird gewaehlt, dann klappt es wieder auf `peek` und die Kamera zoomt
      heran. Vorher setzte der Tipp beide Stufen sofort auf `peek`; weil die
      Etappen-Knoepfe bei `peek` gesperrt sind (`armed`), passierte im
      aufgezogenen Blatt nur ein Zucken — man musste zweimal tippen.

      Die Kamera folgt dem Wechsel `full -> peek` ueber das Karten-Inset
      (`sheetInset`); `shouldRefitOnInsets` passt die Etappe danach mit dem
      neuen Rand ein.
    */
    setFocusedLegIndex((current) => (current === legIndex ? null : legIndex));
    setListSnap("peek");
    setDetailSnap("full");
    applySheetInset("full");
    window.setTimeout(() => {
      setDetailSnap("peek");
      applySheetInset("peek");
    }, SHEET_MOTION_MS + 120);
  }, [applySheetInset]);

  const selectConnection = useCallback((connection: Connection, index: number) => {
    // Der Tipp oeffnet das Detail — er darf es nicht gleich wieder aufziehen.
    raisedAtRef.current = Date.now();
    // Eine Ansicht zur Zeit: der Fahrzeugverlauf weicht der Verbindung.
    setSelectedDeparture(null);
    // Neue Verbindung: erst die ganze Route zeigen, nicht die alte Etappe.
    setFocusedLegIndex(null);
    setActive({ connection, index });
    setSelected({ connection, index });
    /*
      Mobil öffnet das Detail KLEIN (`peek`): Die Route und der Linienverlauf
      auf der Karte sind der Grund, warum man eine Verbindung antippt — bei
      `full` lagen sie komplett hinter dem Blatt. Wer mehr lesen will, zieht
      am Griff oder tippt hinein; beides ist eingerichtet.
    */
    setDetailSnap("peek");
    setListSnap("peek");
    applySheetInset("peek");
  }, [applySheetInset]);

  /**
   * Zurück aus dem Detail: Liste wieder zeigen, Route bleibt auf der Karte.
   * Detail zu, Liste auf peek — mobil ist das der Streifen unten, auf dem
   * Desktop steht die Liste wieder in der Spalte.
   */
  const backToList = useCallback(() => {
    setSelected(null);
    setSelectedDeparture(null);
    setFocusedLegIndex(null);
    setDetailSnap("peek");
    // Zurück aus dem Detail ist die Liste wieder das Ziel: sie soll ganz
    // aufgezogen erscheinen, nicht nur als Streifen (peek).
    setListSnap("full");
    applySheetInset("full");
  }, [applySheetInset]);

  /**
   * Tarif-Sheet oeffnen: Detail bleibt, Liste weg (mobil), Preise darueber.
   *
   * Soll (30.10.): beim Tipp auf den Preis erscheint NUR das Tarif-Sheet —
   * das Verbindungsdetail bleibt als Kontext dahinter stehen, die
   * Ergebnisliste nicht. Vorher rief der Weg mobil `backToList()`: das Detail
   * schloss, die Liste zog auf `full` und stand unter den Preisen.
   *
   * `peek` fuer beide Stufen: die Liste bleibt unsichtbar (`invisible` bei
   * offenem Detail), und das Detail bleibt klein, falls man es nach dem
   * Schliessen der Preise wieder sieht.
   */
  const openFares = useCallback(() => {
    setSearchCompact(true);
    setListSnap("peek");
    setDetailSnap("peek");
    applySheetInset("peek");
  }, [applySheetInset]);

  /**
   * Start-Feld geleert (X im Suchfeld): die Karte gehoert wieder dem eigenen
   * Standort.
   *
   * Vorher tat das X nur das Feld leeren — die Karte blieb auf der alten
   * Haltestelle stehen, obwohl keine mehr gewaehlt war (gemeldet 30.10.).
   * Soll: Karte zurueck auf den eigenen Standort, Abfahrten drumherum.
   *
   * Ohne bekannten Standort bleibt es beim blossen Leeren: eine Ortung
   * ungefragt auszuloesen waere ein Berechtigungsdialog mitten im Tippen.
   */
  const backToMyLocation = useCallback(() => {
    setMapPoint(null);
    setSelected(null);
    setActive(null);
    setFocusedLegIndex(null);
    const now = localNow();
    /*
      Ist ein Ziel gesetzt, geht es hier nur um einen neuen Start — das Ziel
      bleibt stehen. Vorher leerte das X BEIDE Felder (gemeldet 28.11.): wer
      Start und Ziel gewaehlt hatte und den Start korrigierte, verlor auch
      das Ziel.
    */
    const zielGesetzt = Boolean(form?.to);
    setForm((current) => ({
      from: null,
      to: current?.to ?? null,
      via: current?.via ?? null,
      date: current?.date ?? now.date,
      time: current?.time ?? now.time,
      arrival: current?.arrival ?? false,
      options: current?.options ?? {},
    }));
    setShowResult(false);
    search.reset();

    /*
      Ziel noch gesetzt: die Karte NICHT auf den Standort zwingen — der
      Nutzer tippt gleich den naechsten Start. Nur das Blatt schliessen; der
      Standort-Fokus war richtig, als das X noch beide Felder leerte.
    */
    if (zielGesetzt) {
      settlePeek();
      return;
    }

    const hier = myLocation;
    if (!hier) {
      /* Kein Standort bekannt: Kartenmitte zeigen, Listen zu. */
      setFocusMyLocation(null);
      setStartupNearbyClosed(true);
      setListSnap("peek");
      setDetailSnap("peek");
      applySheetInset("peek");
      return;
    }
    setFocusMyLocation(hier);
    setSearchCompact(true);
    settlePeek();
  }, [form?.to, myLocation, search, settlePeek, applySheetInset]);

  /**
   * Kartenklick: Suche zuklappen, beide Sheets klein.
   *
   * `applySheetInset("peek")` gehoert dazu: das Blatt wechselt auf `peek`, der
   * Karten-Inset muss mit. Fehlte er, rechnete die Kamera weiter mit der alten
   * (meist hoeheren) Blatthoehe. Beim ersten Standort-Fix sass der Punkt
   * dadurch unten am Blatt statt in der Mitte des sichtbaren Streifens
   * (gemeldet 13.12.): `collapseAll` setzte die Stufe, aber kein Inset, und der
   * Fokus-Effekt der Karte laeuft VOR dem nachmessenden Effekt.
   */
  const collapseAll = useCallback(() => {
    setSearchCompact(true);
    setListSnap("peek");
    setDetailSnap("peek");
    applySheetInset("peek");
  }, [applySheetInset]);

  /**
   * Nur die Sheets klein stellen, die Maske bleibt offen. Der Filter braucht
   * die aufgeklappte Maske (er liegt darunter, die Felder bleiben sichtbar).
   */
  const collapseSheets = useCallback(() => {
    setListSnap("peek");
    setDetailSnap("peek");
  }, []);

  /**
   * Ergebnisse und Route schliessen, Formular stehen lassen. Beim Tipp auf
   * einen Halt auf der Karte (Wunsch 17.12.): die Maske klappt zu, die
   * Eingaben bleiben aber erhalten.
   */
  const dismissResults = useCallback(() => {
    setSelected(null);
    setSelectedDeparture(null);
    setFocusedLegIndex(null);
    setActive(null);
    setShowResult(false);
    // Gilt auch für die Umkreisliste vom Start: Schliessen heisst zu.
    setStartupNearbyClosed(true);
  }, []);

  /**
   * X in Liste/Abfahrten: Sheet zu UND Suche zurueck auf Anfang (Wunsch
   * 17.12.). Start und Ziel verschwinden aus der Maske, Ergebnisse und
   * Kartenroute fallen weg, und die Schnellwahl steht wieder ohne Kette und
   * ohne Auswahl da — vorher blieb das Formular absichtlich stehen
   * („denselben Suchbegriff sofort wieder oeffnen"). Genau das war nach dem
   * Schliessen aber falsch: der Ring zeigte weiter die alte Verbindung.
   */
  const closeResults = useCallback(() => {
    dismissResults();
    // Formular leeren: die Maske steht wieder leer da (auch am Ring).
    setForm(null);
    setExtra([]);
    search.reset();
    // Maske/Schnellwahl wieder in der Normalform (nicht die schmale Leiste).
    setSearchCompact(false);
    setListSnap("peek");
    setDetailSnap("peek");
    applySheetInset("peek");
  }, [applySheetInset, dismissResults, search]);

  /** Tipp auf die Maske: aufklappen, Sheets klein, damit nichts überdeckt. */
  const expandSearch = useCallback(() => {
    setSearchCompact(false);
    setListSnap("peek");
    setDetailSnap("peek");
  }, []);

  /**
   * Tipp auf ein kleines Sheet: ganz auf, Suche zu.
   * Gibt zurück, ob das Sheet dabei aufgezogen wurde.
   */
  const raiseList = useCallback(() => {
    if (listSnap !== "peek") return false;
    raisedAtRef.current = Date.now();
    setSearchCompact(true);
    setListSnap("full");
    applySheetInset("full");
    return true;
  }, [listSnap, applySheetInset]);

  const raiseDetail = useCallback(() => {
    if (detailSnap !== "peek") return false;
    /*
      Nicht, wenn das Detail gerade durch einen Tipp auf eine Listenzeile
      aufgegangen ist: derselbe Tipp erreicht den frisch eingehängten Inhalt,
      und das Blatt sprang sofort auf `full`. `selectDeparture`/
      `selectConnection` setzen `raisedAtRef` beim Anlegen.
    */
    if (tapOnlyRaisedSheet(raisedAtRef.current, Date.now())) return false;
    setSearchCompact(true);
    setDetailSnap("full");
    return true;
  }, [detailSnap]);

  /** Sheet-Stufe geändert: Karten-Inset für die Routen-Zentrierung nachziehen. */
  const onSnapChange = useCallback((snap: SheetSnap) => {
    applySheetInset(snap);
  }, [applySheetInset]);

  /**
   * Nutzer hat am Griff gezogen: Stufe übernehmen und Inset nachziehen.
   * Die Liste ist das Sheet, das die Karte unten begrenzt — auch wenn das
   * Detail darüber liegt, ist ihre Kante die untere für die Karte.
   */
  const settleList = useCallback(
    (snap: SheetSnap) => {
      setListSnap(snap);
      onSnapChange(snap);
    },
    [onSnapChange],
  );

  const settleDetail = useCallback(
    (snap: SheetSnap) => {
      setDetailSnap(snap);
      /*
        Der Karten-Inset muss der Stufe folgen: vorher blieb er beim Ziehen des
        Details unverändert, die Kamera passte die Route auf den alten Rand ein
        (Route hing zu hoch, gemessen 12.12.).
      */
      applySheetInset(snap);
    },
    [applySheetInset],
  );

  /**
   * Abfrage ausgelöst (automatisch nach Eingabe, Enter oder GPS): Maske zu.
   * Mit Ziel oeffnet das Abfahrts-/Detailblatt GANZ (Ergebnisse sind der Zweck
   * der Suche), nur beim Start allein bleibt es klein, damit die Karte sichtbar
   * ist. Die LISTE bekommt ihre Stufe vom Aufrufer.
   */
  const onTriggered = useCallback((withTarget: boolean) => {
    blurActive();
    setSearchCompact(true);
    setShowResult(true);
    const snap: SheetSnap = withTarget ? "full" : "peek";
    /*
      Nur das Abfahrts-SHEET aufgehen lassen: die Liste bekommt ihre Stufe vom
      Aufrufer (Standort/Kartenpunkt: peek). Vorher zog auch dieser Weg die
      Liste wieder ganz auf.
    */
    setDetailSnap(withTarget ? snap : "peek");
    /*
      Start allein: das Abfahrtsblatt oeffnet sich unten, die Karte zoomt hin.

      Hier stand bis 30.10. `if (!withTarget) setShowResult(false)`. Das war ein
      Fehlgriff bei der Suche nach dem ausgebliebenen Zoom — es sollte den
      Fokus-Effekt freischalten, schaltete aber die LISTE ab: Abfahrten waren
      damit nach jeder Haltestellenwahl unsichtbar (gemeldet 22:54). Der
      Fokus-Effekt prueft inzwischen `departuresShown` statt `showResult`, die
      Zeile ist damit ueberfluessig und schaedlich.
    */
    applySheetInset("peek");
  }, [applySheetInset]);

  /**
   * Dasselbe wie `onTriggered`, aber mit vorgegebener Stufe.
   *
   * Kartenpunkt und Standort suchen zwar, sollen die Liste aber klein lassen —
   * dort ist die Karte der Hauptteil. `onTriggered` laeuft trotzdem (Maske zu,
   * Ergebnisse zeigen), nur die Stufe kommt von hier.
   */
  const onTriggeredStill = useCallback(() => {
    blurActive();
    setSearchCompact(true);
    setShowResult(true);
    setListSnap("peek");
    applySheetInset("peek");
  }, [applySheetInset]);

  /**
   * Frische Position vom Browser. `maximumAge: 0` schliesst den Cache aus —
   * sonst liefert der Browser beim zweiten Tipp dieselbe alte Koordinate.
   * Eine laufende Abfrage wird geteilt (siehe `positionRef`).
   */
  const requestPosition = useCallback((): Promise<GeolocationPosition | null> => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      return Promise.resolve(null);
    }
    if (positionRef.current) return positionRef.current;
    const request = new Promise<GeolocationPosition | null>((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => resolve(pos),
        () => resolve(null),
        { enableHighAccuracy: true, timeout: 10_000, maximumAge: 0 },
      );
    });
    positionRef.current = request;
    void request.finally(() => {
      if (positionRef.current === request) positionRef.current = null;
    });
    return request;


  }, []);

  /**
   * Nur orten, ohne Formular oder Suche: fuer die Schnellwahl, wenn die Mitte
   * noch unbekannt ist. Fragt die Berechtigung erneut an (der Browser zeigt
   * den Dialog nur, wenn sie noch nicht endgueltig verweigert wurde).
   */
  const refreshLocation = useCallback(async (): Promise<void> => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setLocationError(true);
      return;
    }
    setLocationError(false);
    const position = await requestPosition();
    if (!position) {
      setLocationError(true);
      return;
    }
    const coords = `${position.coords.longitude.toFixed(6)},${position.coords.latitude.toFixed(6)}`;
    setMyLocation(coords);
    myLocationAtRef.current = Date.now();
  }, [requestPosition]);

  /**
   * GPS-Knopf in einem Feld: Position holen, als Standort eintragen und die
   * Abfrage sofort ausloesen — unten erscheinen die Abfahrten (bzw. beim Ziel
   * die Verbindungen ab dieser Position).
   */
  const locate = useCallback(
    async (kind: "start" | "target") => {
      if (locatingRef.current) return;
      if (typeof navigator === "undefined" || !navigator.geolocation) return;
      locatingRef.current = true;
      setLocating(kind);
      try {
        setLocationError(false);
        /*
          Frisch orten, ausser der letzte Fix ist wenige Sekunden alt. Frueher
          wurde ein vorhandenes `myLocation` immer wiederverwendet — seit dem
          einen Fix beim Start war es damit dauerhaft gesetzt, und der Knopf
          lieferte die Position vom Seitenaufruf (gemeldet 02.12.).
        */
        const nowMs = Date.now();
        const lastFixIsFresh =
          Boolean(myLocation) && nowMs - myLocationAtRef.current < LOCATION_FRESH_MS;
        const position = lastFixIsFresh ? null : await requestPosition();
        const fresh = position
          ? `${position.coords.longitude.toFixed(6)},${position.coords.latitude.toFixed(6)}`
          : null;
        /*
          Kein frischer Fix: der letzte bekannte Standort bleibt als Rueckfall
          (Timeout, entzogene Berechtigung). Gibt es auch den nicht, bleibt das
          Formular unveraendert — und die Maske sagt, dass es nicht ging.
        */
        const coords = fresh ?? myLocation;
        if (!coords) {
          setLocationError(true);
          return;
        }
        if (!fresh && !lastFixIsFresh) setLocationError(true);
        if (fresh) myLocationAtRef.current = nowMs;
        /*
          Manuell geortet: der spaete Startfix darf die Karte nicht mehr
          zentrieren oder die Maske zuklappen (siehe Ortungs-Effekt unten).
        */
        userActedRef.current = true;

        const [lon, lat] = coords.split(",");
        setMyLocation(coords);
        // Standort loest den Kartenpunkt ab — sonst kaeme nach dem Verbrauchen
        // des Standort-Fokus wieder der alte Punkt zum Zug.
        setMapPoint(null);
        // Karte einmal dorthin ziehen; kein Dauerfolgen (siehe Ortungs-Effekt).
        setFocusMyLocation(coords);
        // Position als eigener Ort: Name "Dein Standort", Koordinaten fuer die Karte.
        const here: Stop = {
          id: `${lon},${lat}`,
          name: t("place.ownLocation"),
          place: "",
          coords: `${lon},${lat}`,
          // Eigenständig markiert: Karte, Suchfeld und Listenkopf zeigen dafür
          // das Ortungs-Symbol statt eines Haltestellen-/Adress-Pins.
          kind: "location",
        };

        const current = form;
        const now = localNow();
        const next: SearchFormValue = {
          from: kind === "start" ? here : (current?.from ?? null),
          to: kind === "target" ? here : (current?.to ?? null),
          via: current?.via ?? null,
          date: current?.date ?? now.date,
          time: current?.time ?? now.time,
          arrival: current?.arrival ?? false,
          options: current?.options ?? {},
        };

        setForm(next);
        setSelected(null);
        setActive(null);
        blurActive();

        if (next.from && next.to) {
          /* Standort als Start: Liste bleibt klein, die Karte gehoert dem Ort. */
          runSearch(next, true);
        } else if (next.from) {
          // Nur Start: Abfahrten rund um die Position, Maske zu, Liste klein.
          setShowResult(true);
          setSearchCompact(true);
          settlePeek();
        }
      } finally {
        locatingRef.current = false;
        setLocating(null);
      }
    },
    // `t` uebersetzt Fehlertexte im Rumpf; fehlt es hier, bliebe die Meldung
    // nach einem Sprachwechsel in der alten Sprache stehen.
    [form, runSearch, settlePeek, myLocation, t, requestPosition],
  );

  /**
   * Karte angetippt: von DIESEM Punkt aus die naechsten Haltestellen suchen.
   *
   * Der Punkt tritt wie der eigene Standort als Start-Ort auf (kind
   * "location"). Ist schon ein Ziel gesetzt, wird die VERBINDUNG von diesem
   * Punkt aus gesucht; sonst die Abfahrten der Haltestellen im Radius
   * (Sheet klein, Maske zu).
   */
  const searchNearbyAt = useCallback(
    (point: { lat: number; lon: number }, feld: "start" | "target" = aktivesFeld) => {
      if (!Number.isFinite(point?.lat) || !Number.isFinite(point?.lon)) return;
      const lon = point.lon.toFixed(6);
      const lat = point.lat.toFixed(6);
      // Wie beim Tippen in der Maske: die Start-Ortung ist damit erledigt.
      userActedRef.current = true;
      const hier: Stop = {
        id: `${lon},${lat}`,
        name: t("place.mapPoint"),
        place: "",
        coords: `${lon},${lat}`,
        kind: "location",
      };
      const current = form;
      const now = localNow();
      const next: SearchFormValue = {
        /* Ziel gewaehlt: der Punkt setzt das Ziel, der Start bleibt. */
        from: feld === "target" ? (current?.from ?? null) : hier,
        to: feld === "target" ? hier : (current?.to ?? null),
        via: current?.via ?? null,
        date: current?.date ?? now.date,
        time: current?.time ?? now.time,
        arrival: current?.arrival ?? false,
        options: current?.options ?? {},
      };
      setForm(next);
      setMapPoint(`${lon},${lat}`);
      setSelected(null);
      setActive(null);
      blurActive();
      setShowResult(true);
      /*
        Auch mit Ziel bleibt die Liste auf peek: ein Kartenpunkt ist ein
        Einstieg zum Weitersuchen, kein fertiger Treffer. Die Karte soll
        sichtbar bleiben — erst ein Tipp auf eine Zeile klappt auf.
      */
      setSearchCompact(true);
      settlePeek();
      if (next.from && next.to) {
        // Beide Felder gefuellt: Verbindung suchen, Liste bleibt klein.
        runSearch(next, true);
      }
    },
    [aktivesFeld, form, runSearch, settlePeek, t],
  );

  /**
   * Beim Start den eigenen Standort holen — die Abfrage startet sofort, damit
   * der Browser die Freigabe erfragt (der Dialog erscheint genau beim ersten
   * Besuch). Wer ablehnt, landet auf der offenen Suchmaske ohne Umkreis-Liste;
   * wer zustimmt, bekommt Punkt, Karte dorthin und eingeklappte Maske.
   * Ein Deep-Link (geteilte Haltestelle/Suche) hat Vorrang und fragt nicht.
   */
  useEffect(() => {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("stop") || params.get("from") || params.get("to")) return;
    // Gleicher Moment wie die Standort-Freigabe: auch Push-Berechtigung anfragen.
    void requestMessagePushOnStart(locale);
    let cancelled = false;
    const onFix = (position: GeolocationPosition) => {
      if (cancelled) return;
      /*
        Der Nutzer war schneller als das GPS (z. B. Haltestelle getippt oder
        schon gesucht): Ortung beenden. Sonst zog der erste (späte) Fix die
        Karte mitten in die Ergebnisse wieder auf den eigenen Standort.
      */
      if (userActedRef.current) return;
      const coords = `${position.coords.longitude.toFixed(6)},${position.coords.latitude.toFixed(6)}`;
      setMyLocation(coords);
      myLocationAtRef.current = Date.now();
      // Nur wenn „In der Naehe" beim Start aktiviert ist: Karte dorthin und
      // Maske zuklappen. Sonst bleibt die Karte, wo sie ist.
      if (startupNearbyAtStart.current) {
        setFocusMyLocation(coords);
        collapseAll();
      }
    };
    /*
      Genau EIN Fix beim Start, damit der Umkreis einmal aufgebaut wird — kein
      `watchPosition`. Wer den Punkt verschieben will, tippt erneut auf den
      Ortungs-Knopf; der holt jetzt immer eine frische Position.
    */
    void requestPosition().then((position) => {
      if (position) onFix(position);
    });
    return () => {
      cancelled = true;
    };
  }, [collapseAll, requestPosition, locale]);

  /** Haltestelle aus dem Karten-Popup übernehmen. */
  /**
   * Halt aus der Karte in Start oder Ziel setzen.
   *
   * Zeigt das Ergebnis sofort: mit beiden Feldern die Verbindungssuche, mit
   * Start allein die Abfahrten dieser Haltestelle.
   *
   * `suchen: false` fuer Aufrufer, die selbst entscheiden (Abfahrts-Links,
   * Naehe-Liste: dort zeigt die Liste Abfahrten, keine Verbindungen).
   */
  const setStop = useCallback(
    (
      kind: "start" | "target",
      stop: { id: string; name: string; place?: string; lon: number; lat: number },
      options?: { suchen?: boolean },
    ) => {
      const picked: Stop = {
        id: stop.id,
        name: stop.name,
        place: stop.place,
        coords: `${stop.lon},${stop.lat}`,
      };
      /*
        Gezielt gewaehlte Haltestelle: der Kartenpunkt-Fokus ist damit erledigt.
        Ohne das blieb er gesetzt und zog die Kamera beim naechsten Tipp wieder
        auf den alten Kartenpunkt.
      */
      setMapPoint(null);
      const now = localNow();
      /*
        Das naechste Formular entsteht INNERHALB von `setForm`: der Updater
        bekommt immer den aktuellen Stand. Vorher las die Funktion `form` aus
        dem Closure — und der Popover-Callback haelt eine Fassung von dem
        Moment, in dem das Popup geoeffnet wurde. Stand dort noch kein Start,
        war `from` null, die Bedingung „beide Felder" nie erfuellt, und die
        Suche lief nie: Feld gefuellt, Popup zu, sonst nichts (gemeldet am
        27.10. fuer Ziel „Bahnhofstrasse" bei Start „Vill").
      */
      let next: SearchFormValue | null = null;
      setForm((current) => {
        next = {
          from: kind === "start" ? picked : (current?.from ?? null),
          to: kind === "target" ? picked : (current?.to ?? null),
          via: current?.via ?? null,
          date: current?.date ?? now.date,
          time: current?.time ?? now.time,
          arrival: current?.arrival ?? false,
          options: current?.options ?? {},
        };
        return next;
      });
      // React ruft den Updater synchron; danach steht der neue Stand fest.
      const gewaehlt = next as SearchFormValue | null;
      if (options?.suchen === false) return;

      setSelected(null);
      setActive(null);
      blurActive();
      setSearchCompact(true);

      if (gewaehlt?.from && gewaehlt.to) {
        /*
          Beides da: Verbindungssuche. Sie laeuft hier, nicht ueber den Effekt
          in `SearchSheet` — das Popup liegt ausserhalb dieses Baums und setzt
          dort keinen Zaehler. Der Aufruf kommt nach dem Render, damit er den
          neuen Formularstand sieht.

          `peek` (Soll 30.10.): die Liste bleibt Streifen, die Karte zeigt die
          Route. Vorher zog dieser Weg beide Blaetter auf `full` — die Route
          lag dann hinter dem Blatt.
        */
        setShowResult(true);
        setListSnap("peek");
        setDetailSnap("peek");
        applySheetInset("peek");
        window.setTimeout(() => void runSearch(gewaehlt, true), 0);
      } else {
        /*
          Nur Start: Abfahrten dieser Haltestelle, gleiche Stufe wie aus dem
          Suchfeld (`peek`). Vorher zog dieser Weg ganz auf, der aus dem
          Suchfeld nicht — derselbe Eingriff, zwei Verhalten (gemeldet 30.10.).
        */
        setShowResult(false);
        setListSnap("peek");
        setDetailSnap("peek");
        applySheetInset("peek");
      }
    },
    [applySheetInset, runSearch],
  );

  /**
   * Karte auf einen Punkt schicken (Fahrtbegleiter: „Auf der Karte zeigen").
   * Setzt den Kartenpunkt und raeumt den alten Standort-Fokus weg, sonst
   * gewaenne `focusMyLocation` und die Karte bliebe beim eigenen Punkt.
   */
  function focusMapPoint(coords: string | null) {
    if (!coords) return;
    setFocusMyLocation(null);
    setMapPoint(coords);
  }

  return {
    form,
    active,
    selected,
    selectConnection,
    backToList,
    showResult,
    setShowResult,
    searchCompact,
    listSnap,
    detailSnap,
    sheetInset,
    connections,
    search,
    nearbyDepartures,
    nearbyUpdatedAt,
    nearbyFetching: nearbySource.isFetching,
    refetchNearby,
    searchNearbyAt,
    selectedDeparture,
    selectDeparture,
    closeDeparture,
    focusedLegIndex,
    focusLeg,
    autoReload,
    changeAutoReload,
    locating,
    locationError,
    departuresMode,
    showStartupNearby,
    isStopPick,
    myLocation,
    mapPoint,
    focusMyLocation,
    focusMapPoint,
    consumeFocusMyLocation,
    runSearch,
    goPage,
    changeForm,
    collapseAll,
    collapseSheets,
    closeResults,
    dismissResults,
    openFares,
    merkeFeld,
    backToMyLocation,
    expandSearch,
    raiseList,
    raiseDetail,
    locate,
    refreshLocation,
    onSnapChange,
    settleList,
    settleDetail,
    onTriggered,
    onTriggeredStill,
    setStop,
  };
}
