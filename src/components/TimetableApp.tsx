"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Stop } from "@/domain/stop";
import type { Connection } from "@/domain/connection";
import { AppShell } from "@/components/shell/AppShell";
import { LOCATION_FOCUS_ZOOM, STOP_FOCUS_ZOOM, type Layer } from "@/components/map/mapLayer";
import {
  DEFAULT_MAP_VIEW_MODE,
  mapViewModeSpec,
  nextMapViewMode,
  type MapViewMode,
} from "@/components/map/mapViewMode";
import type * as ml from "maplibre-gl";
import { SearchSheet } from "@/components/search/SearchSheet";
import { RingSearch } from "@/components/search/RingSearch";
import { readSearchMode, writeSearchMode, type SearchMode } from "@/components/search/searchMode";
import { useSearchModeSwipe } from "@/components/search/useSearchModeSwipe";
import { SearchModeIndicator } from "@/components/search/SearchModeIndicator";

/** `useLayoutEffect` im Browser, `useEffect` beim Server-Rendern (kein Warnhinweis). */
const useIsoLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;
import { ConnectionList } from "@/components/results/ConnectionList";
import { FareSheet } from "@/components/results/FareSheet";
import { useFares, priceFor, readFareTicket, writeFareTicket, type FareChoice } from "@/hooks/useFares";

import { DetailRail } from "@/components/detail/DetailRail";
import { TripRail } from "@/components/departures/TripRail";
import { useTripRun } from "@/hooks/useTripRun";
import { useCompanion } from "@/hooks/useCompanion";
import { companionStopRadii } from "@/domain/companion";
import { CompanionView } from "@/components/companion/CompanionView";
import { CompanionCompass } from "@/components/companion/CompanionCompass";
import { useDeviceHeading } from "@/hooks/useDeviceHeading";
import { connectionFromPlan } from "@/lib/companionRoute";
import { MessageList } from "@/components/messages/MessageList";
import { messagesQuery, useMessages } from "@/hooks/useMessages";
import { AlertBanner } from "@/components/messages/AlertBanner";
import { useQueryClient } from "@tanstack/react-query";
import { VehicleOverlay } from "@/components/map/VehicleOverlay";

// MapLibre ist der groesste Chunk (~500 KB gzipped). Lazy laden, damit die
// Landing Page und die Auskunft ohne Karte schneller starten.
const MapView = dynamic(() => import("@/components/map/MapView").then((m) => m.MapView), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center bg-[var(--canvas)]">
      <div className="size-8 animate-spin rounded-full border-2 border-[var(--line)] border-t-[var(--brand)]" />
    </div>
  ),
});
import { VEHICLES_CHANGE_EVENT, VEHICLES_KEY } from "@/components/shell/AppShell";
import { STORAGE_KEYS, getStoredItem, setStoredItem } from "@/lib/storageKeys";
import type { MapStop } from "@/components/map/toMapStops";
import { DragSheet } from "@/components/ui/DragSheet";
import {
  SHEET_SNAP,
  sheetMaxMobile,
  type SheetSnap,
} from "@/lib/sheetGeometry";
import { SheetStage } from "@/components/ui/useSheetPresence";
import { useSearchView } from "@/hooks/useSearchView";
import { useIsMobile } from "@/hooks/useIsMobile";
import { useBackLayer } from "@/hooks/useBackLayer";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { fokussierenWennSichtbar } from "@/components/ui/useDialog";
import { cn } from "@/lib/cn";
import { MAP_OVERLAY } from "@/lib/sheetMarkers";
import { useT, useLocale } from "@/i18n/provider";

import { parseCoords } from "@/lib/coords";
import { requestCompanionPermissions } from "@/lib/companionPermissions";
import { parseModes } from "@/domain/transportModes";
import { localNow } from "@/lib/zone";

/**
 * Ab hier passen drei Spalten nebeneinander (24 Rand + 420 Liste + 12 + 420
 * Detail + 12 + 420 Preise + 24 Rand). Darunter gibt es nur EINE Spalte neben
 * der Karte: Detail bzw. Tarife ersetzen die Liste an ihrem Platz.
 *
 * Dieselbe Zahl steht in CSS als `min-[1332px]:`/`max-[1331px]:`; fuer die
 * Karten-Insets braucht JS sie ebenfalls, deshalb hier einmal benannt.
 */
const THREE_COLUMN_MIN = 1332;

export function TimetableApp() {
  const t = useT();
  const locale = useLocale();
  const isMobile = useIsMobile();
  /** Drei Spalten (Liste, Detail, Preise) statt einer — steuert die Karten-Insets. */
  const dreiSpalten = useMediaQuery(`(min-width: ${THREE_COLUMN_MIN}px)`);
  /*
    Meldungen sind kein Tab mehr, sondern ein Sheet über der Suchansicht: der
    Eintrag in der Kopfzeile öffnet und schliesst es.
  */
  const [messagesOpen, setMessagesOpen] = useState(false);
  // Filterflaeche: Desktop unter der Suchkarte (ersetzt dort die Liste),
  // mobil als eigenes Bottom-Sheet.

  /** Tarif-Sheet offen (nur für die Verbindung in den Details). */
  const [fareIndex, setFareIndex] = useState<number | null>(null);
  /*
    Verbindung, deren Preise gerade gezeigt werden.

    Mobil schliesst das Oeffnen der Preise das Detail (`backToList`), damit
    Tarif- und Detail-Sheet nicht um denselben Platz kaempfen — dabei wird
    `selected` null und `fareConnections` leer. Der SheetStage-Guard
    (`Boolean(fareConnections[0])`) schlug dann fehl: statt der Preise kam die
    Liste. Die Verbindung wird deshalb beim Oeffnen hier festgehalten und beim
    Schliessen wieder freigegeben.
  */
  const [fareConnection, setFareConnection] = useState<Connection | null>(null);
  /** Welcher Tarif in der Trefferzeile steht (gespeichert). */
  const [fareChoice, setFareChoice] = useState<FareChoice>(() => readFareTicket());

  /*
    Startwert aus dem Theme, NICHT fest "standard".

    `THEME_BOOT_SCRIPT` setzt `data-theme` schon vor dem ersten React-Render.
    Mit einem festen Startwert baute die Karte sich erst hell auf und wurde
    dann per `setStyle` auf dunkel umgebaut — beim Neuladen im Dunkelmodus sah
    man deshalb die helle Karte aufblitzen (gemeldet 29.10.).

    Der Lazy-Initialisierer liest das Merkmal genau einmal. Im Dunkeln startet
    die Karte also direkt mit `contrast`.
  */
  /**
   * Kartenmodus (Ausrichtung): „Norden oben" oder „Kurs folgen". Der Modus gibt
   * die Ausrichtung vor — der Knopf unten rechts schaltet durch, das Drehen per
   * Geste ist deshalb aus (siehe `mapViewMode.ts`). Gilt nur fuer die Sitzung.
   */
  const [mapViewMode, setMapViewMode] = useState<MapViewMode>(DEFAULT_MAP_VIEW_MODE);
  const mapViewSpec = mapViewModeSpec(mapViewMode);

  /*
    Fahrzeugschicht: Zustand aus dem Einstellungsmenue (gleicher Key),
    Kartenobjekt aus `onMapReady`. Beides lebt hier, damit `MapView` nichts
    über Fahrten wissen muss.
  */
  /*
    Der Schalter sitzt im Einstellungsmenue von `AppShell`. Statt den Zustand
    durch drei Komponenten zu reichen, ist die EINE Quelle `localStorage`
    (ADR 0003): `AppShell` schreibt, hier wird gelesen. `storage` feuert nur in
    ANDEREN Tabs; im eigenen Tab meldet `AppShell` die Aenderung ueber das
    `fahrplan:vehicles`-Ereignis (`VEHICLES_CHANGE_EVENT`).
  */
  const [vehiclesOn, setVehiclesOn] = useState(false);
  const [mapInstance, setMapInstance] = useState<ml.Map | null>(null);
  /** Steigt, wenn das Haltestellen-Popup aufgeht — dann geht das Fahrzeug-Popup zu. */
  const [stopPopupSeq, setStopPopupSeq] = useState(0);
  /** Haltestelle, deren Steige die Karte zeigt (Klick auf den Halt). */
  const [mapPlatformStop, setMapPlatformStop] = useState<MapStop | null>(null);
  useEffect(() => {
    const lesen = () => setVehiclesOn(getStoredItem(VEHICLES_KEY) === "1");
    lesen();
    const onStorage = (event: StorageEvent) => {
      if (event.key === VEHICLES_KEY) lesen();
    };
    const onChange = () => lesen();
    window.addEventListener("storage", onStorage);
    window.addEventListener(VEHICLES_CHANGE_EVENT, onChange);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(VEHICLES_CHANGE_EVENT, onChange);
    };
  }, []);

  const [layer, setLayer] = useState<Layer>(() => {
    if (typeof document === "undefined") return "standard";
    return document.documentElement.dataset.theme === "dark" ? "contrast" : "standard";
  });
  const {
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
    nearbyFetching,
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
    myLocation,
    mapPoint,
    focusMyLocation,
    focusMapPoint,
    consumeFocusMyLocation,
    departuresMode,
    showStartupNearby,
    isStopPick,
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
    collapseSearch,
    locate,
    refreshLocation,
    onSnapChange,
    settleList,
    settleDetail,
    onTriggered,
    onTriggeredStill,
    setStop,
  } = useSearchView();

  /** Eingabe der Suchkarte: normale Maske oder Schnellwahl-Ring. */
  const [searchMode, setSearchMode] = useState<SearchMode>("mask");
  /**
   * Der Ring wurde in DIESER Sitzung aktiv eingeschaltet (nicht nur als
   * gespeicherte Vorliebe geladen). Nur dann ist er eine Ebene der
   * Zurueck-Taste: wer den Ring als Standard hat, soll die App nicht mit
   * einem Zurueck-Tipp auf die Maske umstellen.
   */
  const [ringGewechselt, setRingGewechselt] = useState(false);
  /** „In der Naehe" beim Start anzeigen (Einstellung, Standard: an). */
  const [nearbyOnStart, setNearbyOnStart] = useState(true);
  useIsoLayoutEffect(() => {
    setNearbyOnStart(getStoredItem(STORAGE_KEYS.nearbyOnStart) !== "0");
  }, []);
  const chooseNearbyOnStart = (on: boolean) => {
    setNearbyOnStart(on);
    setStoredItem(STORAGE_KEYS.nearbyOnStart, on ? "1" : "0");
  };
  /** Erst nach einem echten Wechsel animieren, nicht beim ersten Laden. */
  const [modeSwitched, setModeSwitched] = useState(false);
  /** Richtung der Wechsel-Animation: neue Karte kommt von rechts oder links. */
  const [modeDirection, setModeDirection] = useState<"left" | "right">("left");
  /**
   * Ring per Tipp auf die Karte zugeklappt. Anders als die Maske klappt der
   * Ring sonst nur bei einer angezeigten Suche zu — ein Tipp auf die Karte
   * soll ihn aber immer zur Zeile machen (Wunsch 17.12.).
   */
  const [ringCollapsed, setRingCollapsed] = useState(false);
  /**
   * Uhrzeit- oder Filterfeld der Suchkarte offen. Dann treten die Sheets unten
   * ganz weg: das aufgeklappte Feld braucht die Hoehe, und die Werte wirken
   * sofort (Wunsch 17.12.: „macht man Uhrzeit oder Filter an, sollen unten alle
   * sichtbaren Sheets ausgeblendet werden").
   */
  const [trayOpen, setTrayOpen] = useState(false);
  const handleTrayOpen = (open: boolean) => {
    setTrayOpen(open);
    if (!open) return;
    // Meldungen und Blaetter weg — sie laegen unter dem offenen Feld.
    setMessagesOpen(false);
    if (isMobile) collapseSheets();
  };
  /** Gespeicherten Modus VOR dem ersten Bild uebernehmen (kein Flackern). */
  useIsoLayoutEffect(() => {
    const mode = readSearchMode();
    setSearchMode(mode);
    // Merkmal fuer das CSS (Boot-Skript setzt es schon; hier fuer Client-Wege).
    document.documentElement.dataset.searchMode = mode;
    /*
      Beim Start beide Suchflaechen zugeklappt lassen: auf dem Telefon wird
      der Ring zur Zeile, die Maske bleibt schmal. So hat das automatisch
      erscheinende „In der Naehe"-Sheet den Platz (Wunsch 18.12.).
    */
    if (mode === "ring") {
      // Nur mit „In der Naehe" zugeklappt starten; sonst wie gewohnt offen.
      if (getStoredItem(STORAGE_KEYS.nearbyOnStart) !== "0") {
        setRingCollapsed(true);
        collapseAll();
      } else {
        expandSearch();
      }
    }
  }, [collapseAll, expandSearch]);
  const chooseSearchMode = (
    mode: SearchMode,
    direction?: "left" | "right",
    options?: { /** Standard-Suchflaeche merken? Bei „zurueck" nicht. */ persist?: boolean },
  ) => {
    /*
      Wechsel von der Suchmaske zur Schnellwahl: die laufende Suche wird
      zurueckgesetzt und geschlossen (Wunsch 17.12.). Umgekehrt (Schnellwahl
      zur Maske) bleibt das Ergebnis stehen.
    */
    if (mode === "ring" && searchMode !== "ring") {
      setRingCollapsed(false);
      closeResults();
    }
    setSearchMode(mode);
    setRingGewechselt(mode === "ring");
    setModeDirection(direction ?? (mode === "ring" ? "left" : "right"));
    setModeSwitched(true);
    /*
      Die Zurueck-Taste wechselt zur Maske, ohne die gespeicherte Vorliebe zu
      ueberschreiben — sie ist ein Schritt, keine Einstellung.
    */
    if (options?.persist !== false) writeSearchMode(mode);
    if (typeof document !== "undefined") document.documentElement.dataset.searchMode = mode;
    // Die neue Karte faengt zugeklappt an: keine ausgeblendeten Sheets erben.
    setTrayOpen(false);
    // Umschalten zur Schnellwahl: gleich aufgeklappt zeigen.
    if (mode === "ring") {
      // Eine Flaeche zur Zeit — offene Meldungen wuerden den Ring verdecken.
      setMessagesOpen(false);
      setRingCollapsed(false);
      expandSearch();
    }
  };

  /*
    Nur die aufgeklappte Karte laesst sich per Wischen umschalten; zugeklappt
    ist die schmale Leiste kein Ort dafuer. Derselbe Zustand steuert den
    kleinen Indikator unter der Karte (zwei Punkte fuer die zwei Masken).
  */
  const ringCompact = isMobile && (ringCollapsed || (searchCompact && showResult));
  const maskCompact = isMobile && searchCompact;
  const searchExpanded = searchMode === "ring" ? !ringCompact : !maskCompact;
  const modeSwipe = useSearchModeSwipe({
    enabled: searchExpanded,
    onSwipe: (direction) =>
      chooseSearchMode(searchMode === "ring" ? "mask" : "ring", direction),
  });

  /**
   * Suchkarte weicht: Maske schmal und — im Ring — zusaetzlich die Zeile. Zwei
   * Auslöser mit demselben Griff: ein beruehrtes Sheet unten und die
   * aufgeklappte Kartenbedienung (Wunsch 21.12.).
   */
  const collapseSearchCard = useCallback(() => {
    collapseSearch();
    if (searchMode === "ring") setRingCollapsed(true);
  }, [collapseSearch, searchMode]);

  /** Eigener Standort als Ort fuer die Mitte des Rings. */
  const ringHere: Stop | null = myLocation
    ? { id: myLocation, name: t("place.ownLocation"), place: "", coords: myLocation, kind: "location" }
    : null;
  /*
    Der Start-Umkreis („In der Naehe") erscheint einmal beim Start bzw. nach
    dem Neuladen — in beiden Suchflaechen (Maske und Schnellwahl), sobald der
    Standort ermittelt ist. Danach uebernimmt die normale Suche.
  */
  const startupNearby = showStartupNearby;

  /*
    Fahrpreise: nur fuer die Verbindung, die gerade in den Details offen ist.
    In der Trefferliste war kein Platz (der Betrag brach um), und eine
    Anfrage je Zeile machte die Liste spuerbar langsam. Im Abfahrtsmodus gibt
    es keine Verbindung, also auch keinen Preis.
  */
  const fareConnections = useMemo(
    () => (fareConnection ? [fareConnection] : selected?.connection ? [selected.connection] : []),
    [selected, fareConnection],
  );
  const fares = useFares({
    connections: fareConnections,
    from: form?.from?.id ?? "",
    to: form?.to?.id ?? "",
    date: form?.date ?? "",
    time: form?.time ?? "",
    arrival: form?.arrival ?? false,
    locale,
  });
  /** Preis der offenen Verbindung, auf den gewählten Tarif gefiltert. */
  const detailFare = useMemo(() => {
    const tickets = fares.byIndex[0] ?? [];
    const ticket = priceFor(tickets, fareChoice);
    const stufeMatch = /-\s*(\d+)\s*$/.exec(ticket?.name ?? "");
    return ticket?.price
      ? { value: ticket.price.value, kind: ticket.kind, stufe: stufeMatch ? Number(stufeMatch[1]) : null }
      : null;
  }, [fares.byIndex, fareChoice]);

  /**
   * Oberer Kartenrand (mobil): Hoehe der Suchmaske, gemessen ab der
   * Kartenleinwand. Die Karte muss Route und Fokuspunkt darunter einpassen —
   * sonst verschwindet der obere Teil hinter der Maske.
   */
  const [chromeTop, setChromeTop] = useState(0);
  const searchCardRef = useRef<HTMLDivElement | null>(null);
  /** Oberkante der Verbindungsliste (Desktop) — daran richtet sich das Detail aus. */
  const [listTop, setListTop] = useState<number | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!isMobile) {
      setChromeTop(0);
      document.documentElement.style.removeProperty("--chrome-top");
      return;
    }
    /*
      Die Suchkarte steht in einem absolut positionierten Container; dessen
      Ref füllt das Layout (Höhe 0, Kante unter der Topbar). Gemessen wird
      deshalb das Formular selbst — erst nach dem ersten Paint, sonst ist die
      Geometrie noch nicht geschrieben.
    */
    const measure = () => {
      // Die ganze Suchflaeche samt Indikator darunter (Formular ODER Ring).
      const shell = searchCardRef.current;
      if (!shell) return;
      const shellBottom = shell.getBoundingClientRect().bottom;
      const viewportBottom = Math.max(0, Math.round(shellBottom + 8));
      // Als CSS-Variable viewport-relativ: Sheets enden beim Aufziehen unter
      // der Maske (`--sheet-max-mobile-full`, gerechnet mit `100dvh`).
      document.documentElement.style.setProperty("--chrome-top", `${viewportBottom}px`);
      /*
        Der Karten-Inset zaehlt ab der KARTENLEINWAND, nicht ab dem Viewport:
        die Karte beginnt erst unter der Kopfzeile. Ohne den Abzug war der
        obere Rand um die Kopfhoehe zu gross — Route und Fokus sassen zu tief
        und liessen oben zu viel Luft (gemessen 21.12.: Kopfzeile 59 px).
      */
      const stageTop = stageRef.current?.getBoundingClientRect().top ?? 0;
      setChromeTop(Math.max(0, Math.round(shellBottom - stageTop + 8)));
    };
    // Zweimal: einmal nach dem Paint, einmal verzögert für nachgeladene Zeilen.
    const frame = window.requestAnimationFrame(measure);
    const lateMeasure = window.setTimeout(measure, 300);
    const observer = new ResizeObserver(measure);
    const shell = searchCardRef.current;
    if (shell) observer.observe(shell);
    window.addEventListener("resize", measure);
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(lateMeasure);
      observer.disconnect();
      window.removeEventListener("resize", measure);
      document.documentElement.style.removeProperty("--chrome-top");
    };
  }, [isMobile, searchCompact, searchMode]);

  /*
    Meldungen im Hintergrund vorladen, sobald die App steht: sie liegen in
    einem eigenen Sheet und sollen beim ersten Oeffnen nicht erst laden.
  */
  const queryClient = useQueryClient();
  useEffect(() => {
    void queryClient.prefetchQuery(messagesQuery(locale));
  }, [queryClient, locale]);

  /*
    Die Karte folgt dem Modus, laesst aber Satellit in Ruhe.

    Regel (A):
      hell    -> standard
      dunkel  -> contrast
      Satellit bleibt Satellit, in beiden Modi

    Beobachtet wird `data-theme` am <html>, das der Schalter in der Kopfzeile
    setzt — so folgt die Karte auch, wenn das Geraet selbst umschaltet.

    Vorher setzte der Effekt IMMER `contrast` oder `standard` und warf damit
    jede bewusste Satellit-Wahl weg, sobald der Modus wechselte (gemeldet
    29.10.). Jetzt wird nur getauscht, wenn der aktuelle Satz ueberhaupt ein
    Theme-Satz ist.
  */
  useEffect(() => {
    const apply = () => {
      if (typeof document === "undefined") return;
      const dunkel = document.documentElement.dataset.theme === "dark";
      /*
        `setLayer` mit Updater statt mit einem konstanten Wert: der Effekt
        laeuft in `[]` und wuerde sonst den Stand vom ersten Render sehen.
        Der Updater entscheidet am AKTUELLEN Satz.
      */
      setLayer((aktuell) => {
        if (aktuell === "satellite") return aktuell;
        return dunkel ? "contrast" : "standard";
      });
    };
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => observer.disconnect();
  }, []);

  /*
    Haltestelle aus der Naehe-Liste uebernehmen: als Start setzen — dadurch
    zeigt die Liste die Abfahrten genau dieser Haltestelle.
  */
  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<{ id: string; name: string; lon: number; lat: number }>).detail;
      if (!detail?.id) return;
      // Abfahrten einer Haltestelle, keine Verbindungssuche: kein Auto-Lauf.
      setStop("start", { id: detail.id, name: detail.name, lon: detail.lon, lat: detail.lat }, { suchen: false });
    };
    document.addEventListener("sta:pick-stop", handler);
    return () => document.removeEventListener("sta:pick-stop", handler);
  }, [setStop]);

  /**
   * Desktop: die Detailspalte beginnt auf derselben Höhe wie die
   * Verbindungsliste, also direkt unter der Suchkarte. Deren Höhe ist nicht
   * statisch (Vorschlagszeile, Zeitfenster, Filter) und wird deshalb gemessen —
   * dasselbe Verfahren wie `--chrome-top` mobil.
   */
  useEffect(() => {
    if (isMobile) {
      setListTop(null);
      return;
    }
    const measure = () => {
      const stage = stageRef.current;
      const card = searchCardRef.current;
      if (!stage || !card) return;
      const bottom = card.getBoundingClientRect().bottom - stage.getBoundingClientRect().top;
      // 12 px = Abstand zwischen Suchkarte und Liste (md:gap-3).
      setListTop(Math.round(bottom + 12));
    };
    const frame = window.requestAnimationFrame(measure);
    const observer = new ResizeObserver(measure);
    if (searchCardRef.current) observer.observe(searchCardRef.current);
    window.addEventListener("resize", measure);
    return () => {
      window.cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [isMobile]);

  /*
    Push-Benachrichtigung: Klick oeffnet `?messages=1`, ein schon laufendes
    App-Fenster bekommt dieselbe Absicht per postMessage. Danach steht das
    Meldungs-Sheet sofort offen.
  */
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("messages") === "1") {
      collapseAll();
      setMessagesOpen(true);
      params.delete("messages");
      const query = params.toString();
      window.history.replaceState(
        null,
        "",
        `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`,
      );
    }
    if (!("serviceWorker" in navigator)) return;
    const onPushOpen = (event: MessageEvent) => {
      if ((event.data as { type?: string } | null)?.type === "push-open-messages") {
        collapseAll();
        setMessagesOpen(true);
      }
    };
    navigator.serviceWorker.addEventListener("message", onPushOpen);
    return () => navigator.serviceWorker.removeEventListener("message", onPushOpen);
  }, [collapseAll]);

  // deep link: /?from=&to= preselects a shared search
  // (läuft genau einmal: die Abhängigkeiten ändern sich mit jedem Formular)
  const deepLinkDone = useRef(false);
  useEffect(() => {
    if (deepLinkDone.current) return;
    const params = new URLSearchParams(window.location.search);
    const from = params.get("from");
    const to = params.get("to");
    if (from && to) {
      /*
        Geteilte Verbindung: die Suche wiederherstellen. Dafür braucht es Name
        und Koordinate — die ID allein reicht nicht (kein Endpunkt dafür).
        Ältere Links ohne Namen öffnen wie bisher nur die App.
      */
      const fromCoord = parseCoords(params.get("fromCoord"));
      const toCoord = parseCoords(params.get("toCoord"));
      const fromName = params.get("fromName");
      const toName = params.get("toName");
      if (!fromCoord || !toCoord || !fromName || !toName) return;
      const stop = (id: string, name: string, place: string | null, coords: { lat: number; lon: number }): Stop => ({
        id,
        name,
        place: place ?? undefined,
        coords: `${coords.lon},${coords.lat}`,
      });
      const value = {
        from: stop(from, fromName, params.get("fromPlace"), fromCoord),
        to: stop(to, toName, params.get("toPlace"), toCoord),
        via: null,
        date: params.get("date") ?? localNow().date,
        time: params.get("time") ?? localNow().time,
        arrival: params.get("arr") === "1",
        options: { modes: parseModes(params.get("modes")) },
      };
      deepLinkDone.current = true;
      // Formular setzen (changeForm) UND suchen (runSearch) — runSearch allein
      // füllt die Felder nicht, dann stünde die Liste ohne Suchbegriffe da.
      changeForm(value);
      runSearch(value);
      return;
    }
    /*
      Abfahrts-Link (?stop=&name=&coord=): genau eine Haltestelle. Es gibt
      keinen Endpunkt, der eine Haltestelle allein über ihre ID liefert,
      deshalb steht sie vollständig im Link und wird hier direkt aufgebaut.
    */
    const stopId = params.get("stop");
    const name = params.get("name") ?? "";
    const coords = parseCoords(params.get("coord"));
    if (!stopId || !name || !coords) return;
    deepLinkDone.current = true;
    /*
      Der Tab steht beim Start bereits auf „Verbindung" — kein Dispatch nötig.
      `suchen: false`: ein Abfahrts-Link zeigt Abfahrten, keine Verbindung; und
      Start und Ziel sind hier nie beide gesetzt, eine Suche liefe ins Leere.
    */
    setStop(
      "start",
      { id: stopId, name, place: params.get("place") ?? undefined, lon: coords.lon, lat: coords.lat },
      { suchen: false },
    );
    setShowResult(true);
    // Maske einklappen: sonst verdeckt sie mobil die geteilten Abfahrten.
    collapseAll();
  }, [setStop, setShowResult, collapseAll, runSearch, changeForm, locale]);

  const toMapStop = (stop: Stop | null | undefined): MapStop | null => {
    if (!stop) return null;
    const coords = parseCoords(stop.coords);
    if (!coords) return null;
    return { id: stop.id, name: stop.name, place: stop.place ?? "", lat: coords.lat, lon: coords.lon };
  };

  const activeStops = useMemo(
    () => [form?.from, form?.to, form?.via]
      .map(toMapStop)
      .filter((stop): stop is MapStop => Boolean(stop)),
    [form?.from, form?.to, form?.via],
  );
  /*
    Karte zeigt die angetippte Verbindung; ohne Tipp die erste als Vorschau —
    aber nur im Verbindungsmodus. Ohne Ziel gehört keine Route mehr auf die
    Karte: dann sollen die Abfahrten der Start-Haltestelle zu sehen sein.
  */
  /*
    Nur solange die Ergebnisse offen sind. Wird das Verbindungsfenster per X
    geschlossen, bleibt `form` stehen (damit man denselben Suchbegriff wieder
    öffnen kann) — die Route gehörte dann aber zur geschlossenen Liste, bliebe
    als Geisterlinie auf der Karte und würde die Haltestellen weiter dämpfen
    (`fp-dimmed` hängt an `connection`).
  */
  /*
    Detailansicht einmal definiert: Desktop zeigt sie in der Spalte anstelle
    der Liste, mobil im Bottom-Sheet. Beide haben dieselben Daten und dasselbe
    X — sonst laufen die zwei Ansichten auseinander.
  */
  /** Abfahrtsliste sichtbar: gewählter Start ODER Umkreis beim Start. */
  const departuresShown = departuresMode || startupNearby;
  /*
    Sobald eine Suche gestartet ist (beide Felder), gehoert die Kamera den
    Ergebnissen. `showResult` allein reicht nicht: es steht auch im
    Abfahrtsmodus an.
  */
  const sucheLaeuft = Boolean(form?.from && form?.to);

  /*
    Beide Ansichten teilen sich denselben Platz: die Verbindungsdetails oder
    der Fahrzeugverlauf einer Abfahrt. `selected` hat Vorrang — beim Auswaehlen
    wird die jeweils andere zurueckgesetzt (siehe useSearchView).
  */
  /*
    Ganze Fahrt zur offenen Abfahrt: alle Halte plus Fahrspur. Sie wird sowohl
    fuer die Liste (vollstaendiger Verlauf) als auch fuer die Karte (echte
    Fahrspur) gebraucht — deshalb hier oben geholt und nach unten gereicht.
  */
  const { run: tripRun } = useTripRun(selectedDeparture);

  /*
    Fahrtbegleiter: ein aktiver Plan, Zustand in `fahrplan:companion`. Der
    Server bekommt dieselbe Fahrt, damit er bei geschlossenem Tab weitermeldet.

    Ortung und Geofence teilen sich den Radar-Schalter. Beim Oeffnen des Sheets
    ist er per Default an; wer ihn manuell ausschaltet, behaelt diese Wahl
    auch ueber Schliessen/Oeffnen hinweg. Ist das Sheet zu (auch mobil nicht
    mehr sichtbar), wird nicht geortet. Peek zaehlt als offen.
  */
  const [companionOpen, setCompanionOpen] = useState(false);
  /** GPS-Ortung und Kartenfolgen — normaler Tipp auf den Standort-Knopf. */
  const [locationOn, setLocationOn] = useState(true);
  /**
   * Fangradien auf der Karte — verstecktes Extra: nur per langem Halten oder
   * Doppeltipp auf den Standort-Knopf zu erreichen und standardmaessig aus
   * (Wunsch 21.12.). Hat mit der Ortung nichts zu tun: die Ringe kommen aus
   * dem Plan.
   */
  const [geofenceRings, setGeofenceRings] = useState(false);
  /*
    Ortung und Karten-Folgen haengen am Standort-Schalter. Die Geofence laeuft
    aber unabhaengig vom geoeffneten Begleiter, solange ein Plan aktiv und die
    Seite sichtbar ist: Wer den Begleiter schliesst, um Karte oder Suche zu
    benutzen, soll den Start trotzdem nicht verlieren. Das Karten-Folgen bleibt
    weiterhin nur bei geoeffnetem Begleiter aktiv. Ist der Schalter aus, wird
    weder geortet noch die Kamera auf den Standort gezogen.
  */
  const companion = useCompanion({
    trackPosition: locationOn,
    preStartTrackPosition: locationOn,
  });
  const companionTracking = companionOpen && locationOn;
  // Neuer Begleiter-Plan: Ortung wieder an, die versteckten Ringe wieder aus.
  const companionPlanIdRef = useRef<string | null>(null);
  useEffect(() => {
    const id = companion.plan?.id ?? null;
    if (id && id !== companionPlanIdRef.current) {
      setLocationOn(true);
      setGeofenceRings(false);
    }
    companionPlanIdRef.current = id;
  }, [companion.plan?.id]);
  /** Mobil: Stufe des Begleiter-Sheets (voll oder klein). */
  const [companionSnap, setCompanionSnap] = useState<SheetSnap>("full");
  /** Etappe, auf die die Karte beim Begleiter schaut (Chips/Pfeile). */
  const [companionLeg, setCompanionLeg] = useState<number | null>(null);
  /**
   * Karte zeigt die Begleiter-Route auch bei geschlossenem Sheet. Mobil
   * schliesst „Auf der Karte zeigen" das Sheet; ohne diesen Merker fiele die
   * Karte auf die Suchroute zurueck und die Etappe wuerde nicht gezoomt.
   */
  const [companionMap, setCompanionMap] = useState(false);
  /**
   * Kompass ueber der Karte: eigener Schalter neben dem Karten-Knopf. Beim
   * Schliessen des Begleiters faellt er zurueck (siehe `onClose`).
   */
  const [companionCompass, setCompanionCompass] = useState(false);
  const deviceHeading = useDeviceHeading();

  /*
    Ausrichtung, die an die Karte geht: „Norden oben" ist 0, „Kurs folgen"
    ist der Geraetekurs. Ohne Sensorwert (Desktop, abgelehnte Erlaubnis)
    bleibt die Karte nach Norden stehen — dieselbe Einschraenkung kennt der
    Kompass des Begleiters.
  */
  const mapBearing = mapViewMode === "heading" ? (deviceHeading.heading ?? 0) : 0;

  const toggleMapViewMode = () => {
    const next = nextMapViewMode(mapViewMode);
    /*
      „Kurs folgen" braucht den Geraetekurs. Die Abfrage muss aus der Geste
      heraus passieren (iOS), deshalb hier und nicht in einem Effekt.
    */
    if (next === "heading") deviceHeading.enable();
    setMapViewMode(next);
  };
  useEffect(() => {
    if (!companionOpen) return;
    setCompanionLeg(companion.state?.legIndex ?? null);
  }, [companionOpen, companion.state?.legIndex, companion.plan?.id]);

  // Eine neue Verbindung/Abfahrt uebernimmt die Karte wieder; ohne Fahrt
  // verschwindet die Begleiter-Route.
  useEffect(() => {
    if (selected || selectedDeparture) setCompanionMap(false);
  }, [selected, selectedDeparture]);
  useEffect(() => {
    if (!companion.plan) {
      setCompanionMap(false);
      setCompanionCompass(false);
    }
  }, [companion.plan]);

  const companionActive = Boolean(
    companion.plan &&
      companion.state &&
      companion.state.phase !== "done" &&
      companion.state.phase !== "cancelled",
  );

  /**
   * Begleiter oeffnen; andere Sheets weichen der Vollansicht.
   *
   * `collapseAll` steht bewusst ZULETZT: `backToList` und `closeDeparture`
   * ziehen die Liste jeweils auf `full` (sie ist ihr normales Ziel). Stand
   * `collapseAll` davor, blieb „In der Naehe" nach dem Schliessen des
   * Begleiters aufgezogen statt auf `peek` (gemeldet 18.12.).
   */
  const openCompanion = () => {
    setCompanionOpen(true);
    setCompanionSnap("full");
    setMessagesOpen(false);
    backToList();
    closeDeparture();
    setFareIndex(null);
    collapseAll();
  };
  const openCompanionRef = useRef(openCompanion);
  openCompanionRef.current = openCompanion;

  /**
   * Der Begleiter oeffnet sich automatisch NUR beim Versand der ersten
   * Benachrichtigung dieser Fahrt — nicht mehr, weil die Startzeit erreicht
   * ist. Ein Neustart nach dieser ersten Meldung findet sie in `state.sent`
   * und oeffnet deshalb nichts; wer ihn schliesst, bekommt ihn nicht wieder.
   */
  const autoOpenedNotification = useRef<string | null>(null);
  useEffect(() => {
    const event = companion.firstNotification;
    if (!event || !companionActive) return;
    if (autoOpenedNotification.current === event.key) return;
    autoOpenedNotification.current = event.key;
    openCompanionRef.current();
  }, [companion.firstNotification, companionActive]);

  /** Kopfzeilen-Eintrag: Begleiter oeffnen/schliessen. */
  const toggleCompanion = () => {
    if (companionOpen) {
      setCompanionOpen(false);
      return;
    }
    openCompanion();
  };

  // Deep-Link aus der Push-Meldung: `?companion=1` oeffnet die Details.
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (new URLSearchParams(window.location.search).get("companion") === "1") {
      setCompanionOpen(true);
    }
  }, []);

  // Der Service Worker schickt bei einem Tipp auf die Push-Meldung diese
  // Nachricht, wenn die App schon offen ist.
  useEffect(() => {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type === "push-open-companion") setCompanionOpen(true);
    };
    navigator.serviceWorker.addEventListener("message", onMessage);
    return () => navigator.serviceWorker.removeEventListener("message", onMessage);
  }, []);

  /*
    Meldungen fuer das Warnbanner. Dieselbe Query wie im Meldungs-Sheet —
    der Cache teilt sie, es laeuft also keine zweite Anfrage.
  */
  const { data: meldungen } = useMessages();
  /*
    Badge am Megafon: dieselbe Auswahl wie das Banner — sehr hohe Stufe UND
    vom Absender als Banner markiert. Vorher zaehlte es alle `veryHigh`, dann
    stand dort 3, waehrend nur 2 Streifen zu sehen waren.
    Nicht die ungelesenen: das Badge zeigt, dass etwas Wichtiges aktiv ist.
  */
  const alertCount = (meldungen ?? []).filter(
    (m) => m.priority === "veryHigh" && m.type === "bannerInfo",
  ).length;

  /*
    Tarif-Sheet schliessen, sobald eine ANDERE Verbindung gewaehlt wird: die
    Preise gehoerten zur vorigen Verbindung. Ohne das blieb es auf dem Desktop
    rechts stehen, waehrend das Detail schon eine andere Fahrt zeigte.

    Wichtig ist das Wort „andere“: `null` zaehlt NICHT als Wechsel. Mobil
    schliesst das Oeffnen der Preise das Detail (`backToList`), damit beide
    nicht um denselben Platz kaempfen — dabei wird `selected` null. Reagierte
    der Effekt darauf, loeschte er das gerade gesetzte `fareIndex` sofort
    wieder, und der Tipp auf den Preis tat nichts mehr (gemeldet 29.10.).
  */
  const gewaehlteVerbindung = selected?.index ?? null;
  const letzteVerbindungRef = useRef<number | null>(null);
  useEffect(() => {
    const vorher = letzteVerbindungRef.current;
    letzteVerbindungRef.current = gewaehlteVerbindung;
    // Nur ein Wechsel zwischen zwei echten Verbindungen schliesst die Preise.
    if (gewaehlteVerbindung === null) return;
    if (vorher !== null && vorher !== gewaehlteVerbindung) setFareIndex(null);
  }, [gewaehlteVerbindung]);

  /**
   * Tarif-Sheet schliessen — ein Weg fuer X und Zurueck-Taste.
   *
   * Mobil hat das Oeffnen der Preise das Detail aus der Auswahl genommen
   * (`openFares` laesst es stehen, die Liste weicht aber); der gemerkte
   * `fareConnection` holt es zurueck. Auf dem Desktop steht das Detail
   * ohnehin noch, dort wird nur das Blatt geschlossen.
   */
  const closeFares = useCallback(() => {
    setFareIndex(null);
    if (!isMobile) return;
    const wieder = fareConnection;
    if (wieder) selectConnection(wieder, 0);
    setFareConnection(null);
  }, [isMobile, fareConnection, selectConnection]);

  const rail = selected ? (
    <DetailRail
      connection={selected.connection}
      /*
        Mobil die echte Blattstufe: bei `peek` greifen die Etappen erst nach
        dem Aufziehen. Desktop hat kein Ziehen — dort ist immer Platz.
      */
      sheetSnap={isMobile ? detailSnap : "full"}
      fare={detailFare}
      fareKindLabel={
        detailFare ? `${t(`fare.label.${detailFare.kind}`)}${detailFare.stufe ? ` ${detailFare.stufe}` : ""}` : undefined
      }
      onOpenFares={() => {
        /*
          Preis antippen zeigt NUR die Preise (Soll 30.10.). Vorher lief mobil
          `backToList`: Detail zu, Liste auf `full` — die Preise standen darunter.
          Jetzt bleibt das Detail als Kontext stehen, die Liste bleibt zu, und
          das Tarif-Sheet liegt mit `z-40` darueber.
        */
        openFares();
        setFareConnection(selected?.connection ?? null);
        setFareIndex(0);
      }}
      onClose={() => {
        backToList();
        /*
          Unter 1332 px steht das Detail an der Stelle der Liste; beim
          Schliessen kommt die Liste zurueck. Der Fokus lag beim Oeffnen auf
          der Zeile und ist mit ihr verschwunden — ohne diesen Schritt landete
          er auf `<body>` und die Tastatur begann wieder beim Skip-Link
          (gemessen 07.12.). Mobil erledigt das `Sheet` selbst.
        */
        if (isMobile) return;
        fokussierenWennSichtbar(() =>
          document.querySelector<HTMLElement>('[data-testid="connection-row"]'),
        );
      }}
      onFocusLeg={focusLeg}
      onStartCompanion={(connection) => {
        if (!companion.start(connection)) return;
        // Standort und Push im selben Klick anfragen (falls noch offen).
        requestCompanionPermissions(locale);
        setCompanionOpen(true);
        setCompanionSnap("full");
        setMessagesOpen(false);
        backToList();
        setFareIndex(null);
      }}
      focusedLeg={focusedLegIndex}
      shareContext={
        form
          ? {
              from: form.from,
              to: form.to,
              // Live-Modus: kein fester Wert — dann die aktuelle Zeit teilen.
              date: form.date || localNow().date,
              time: form.time || localNow().time,
              arrival: form.arrival,
            }
          : undefined
      }
    />
  ) : selectedDeparture ? (
    <TripRail
      departure={selectedDeparture}
      run={tripRun}
      onClose={closeDeparture}
      onStartCompanion={(departure) => {
        if (!companion.startFromDeparture(departure)) return;
        requestCompanionPermissions(locale);
        setCompanionOpen(true);
        setCompanionSnap("full");
        setMessagesOpen(false);
        closeDeparture();
      }}
    />
  ) : null;

  /** Ein Detail ist offen — Liste macht mobil Platz bzw. weicht am Desktop. */
  const detailOpen = Boolean(selected || selectedDeparture);

  /*
    Blatt kurz im Baum halten, damit der Austritt sichtbar ist: `rail` wird mit
    dem Zustand sofort null — ohne den letzten Inhalt haette CSS nichts mehr zu
    animieren. Uebergang nur ueber Opacity (siehe globals.css).
  */
  const [sheetPraesent, setSheetPraesent] = useState(false);
  useEffect(() => {
    if (detailOpen) {
      setSheetPraesent(true);
      return;
    }
    const timer = window.setTimeout(() => setSheetPraesent(false), 260);
    return () => window.clearTimeout(timer);
  }, [detailOpen]);

  /** Letzter Inhalt fuer die Austritts-Animation. */
  const letztesRail = useRef(rail);
  if (rail) letztesRail.current = rail;
  const railImBaum = rail ?? letztesRail.current;

  /*
    Zurueck-Taste (Android-Navigationsleiste, Browser-Zurueck): schliesst die
    oberste offene Ebene, statt die Seite zu verlassen bzw. die installierte
    App zu schliessen. Die Reihenfolge im Stapel kommt vom Zeitpunkt des
    Oeffnens, nicht aus dieser Liste (siehe `lib/backStack.ts`).

    Registriert wird der LOGISCHE Zustand, nicht die gerenderte Flaeche:
    Meldungen, Preise und Begleiter werden mobil und auf dem Desktop an
    verschiedenen Stellen gezeichnet — pro Flaeche gaebe es doppelte
    History-Eintraege.

    Bewusst KEINE Ebenen: die Blattstufe (`peek`/`full` ist Ziehen, keine
    Navigation), `sheetPraesent` (Austrittsanimation) und `active` (Route auf
    der Karte). Karten-Popups registrieren sich in `MapView`/`VehicleOverlay`,
    wo ihr Zustand liegt.
  */
  useBackLayer("tarife", fareIndex !== null && Boolean(fareConnections[0]), closeFares);
  useBackLayer("meldungen", messagesOpen, () => setMessagesOpen(false));
  useBackLayer("kompass", companionCompass && companionOpen, () => setCompanionCompass(false));
  useBackLayer("begleiter", companionOpen, () => setCompanionOpen(false));
  useBackLayer("uhrzeit-filter", trayOpen, () => handleTrayOpen(false));
  useBackLayer("detail", detailOpen, backToList);
  useBackLayer("ergebnisse", showResult, () => {
    /*
      Einen Schritt zurueck: Liste zu, Suchmaske mit den bisherigen Feldern
      wieder offen. Das X in der Liste leert das Formular (`closeResults`) —
      Zurueck soll nichts wegwerfen.
    */
    dismissResults();
    expandSearch();
  });
  useBackLayer("ring", searchMode === "ring" && ringGewechselt, () =>
    chooseSearchMode("mask", undefined, { persist: false }),
  );

  /*
    Mobil: liegt unten ein Sheet ueber der Karte? Dann weichen Zoom- und
    Nord-Knoepfe, denn sie wuerden im Blatt stehen (Wunsch 19.12.). Die
    Bedingung spiegelt die Render-Bedingungen der Blaetter darunter: Liste,
    Detail, Tarife, Begleiter und Meldungen. Der Desktop ignoriert das (dort
    stehen die Knoepfe immer unten rechts).
  */
  const bottomSheetVisible =
    isMobile &&
    (messagesOpen ||
      companionOpen ||
      (fareIndex !== null && Boolean(fareConnections[0])) ||
      ((detailOpen || sheetPraesent) && !messagesOpen && fareIndex === null && !trayOpen) ||
      (!messagesOpen &&
        (showResult || startupNearby) &&
        Boolean(search.data || departuresShown || search.isPending) &&
        !detailOpen &&
        !trayOpen));

  /*
    Eine Route braucht Start und Ziel. Fehlt eines der Felder (z. B. beide per X
    geleert), darf die alte Verbindung nicht weiter gezeichnet und eingepasst
    werden — sonst zieht die Karte beim Leeren wieder zur alten Strecke
    („springt auf meinen Standort zurueck").
  */
  /*
    Die Vorschau (erste Verbindung) gehoert zur LISTE, nicht zum Detail.

    Soll (30.10.): beim ersten Oeffnen der Verbindungsliste wird die erste
    Verbindung einmal eingepasst; danach zieht die Kamera nur noch nach, wenn
    eine andere Verbindung gewaehlt oder dessen Detail geoeffnet wird. Vorher
    hing die Vorschau nur an `showResult` — die Route blieb also auch dann
    eingepasst, wenn die Liste danach auf `peek` ging, und die Kamera sprang
    beim Schliessen des Details erneut auf die erste Verbindung zurueck.
    Deshalb gilt sie nur, solange KEIN Detail offen ist (das zeigt `active`).
  */
  const vorschau =
    !selected && !selectedDeparture && !active ? (connections[0] ?? null) : null;
  const route =
    departuresMode || !showResult || !form?.from || !form?.to
      ? null
      : (active?.connection ?? vorschau);
  /*
    Ausgegraut wird nur, was zu einer GEZEIGTEN Verbindung gehört. Ohne
    Verbindung gehören die Haltestellen der (noch) gefüllten Felder ins Bild —
    auch nach dem Schließen des Fensters ist dann keine mehr abgeblendet.
  */
  /*
    Fahrtbegleiter: die Karte zeigt die aktive Etappe. Die synthetische
    Verbindung hat immer genau eine Etappe, damit `fitRoute` beim Etappenwechsel
    einmal neu einpasst und bei jedem Poll (neue Halte) nicht erneut springt.
  */
  const showCompanionMap = companionOpen || companionMap;
  const companionMapRoute = useMemo(() => {
    if (!showCompanionMap || !companion.plan) return null;
    return connectionFromPlan(companion.plan, companion.live);
  }, [showCompanionMap, companion.plan, companion.live]);

  const activeIds =
    showCompanionMap && companion.plan && companion.state
      ? companion.plan.legs.flatMap((leg) => [leg.from.id, leg.to.id])
      : route
        ? [form?.from?.id, form?.to?.id, form?.via?.id]
        : [];

  const companionGeofenceValue = useMemo(
    () => companionStopRadii(companion.plan, companion.state, companion.position),
    [companion.plan, companion.state, companion.position],
  );
  /*
    Der eigene Standortpunkt auf der Karte folgt beim aktiven Begleiter dessen
    frischer Ortung. Vorher hing er nur an `myLocation` (ein Fix beim Start
    bzw. manueller Ortungs-Knopf) und blieb waehrend der Bewegung stehen.
  */
  const companionPositionCoords = companion.position
    ? `${companion.position.lon.toFixed(6)},${companion.position.lat.toFixed(6)}`
    : null;

  /*
    Ziel des Kompasspfeils: derselbe Halt, den die Statusbox gross zeigt — vor
    dem Einstieg der Abfahrtshalt, waehrend der Fahrt der Ausstieg der Etappe.
    Bewusst aus Plan und Zustand gerechnet statt aus der Zeilenlogik in
    `CompanionView`: so bleibt es reaktiv, wenn der Reducer weiterschaltet.
  */
  const compassLeg = companion.plan?.legs[companion.state?.legIndex ?? 0] ?? null;
  const compassBoarding =
    companion.state?.phase === "before-boarding" ||
    companion.state?.phase === "waiting-transfer";
  const compassTarget = compassLeg
    ? compassBoarding
      ? (compassLeg.from.coords ?? null)
      : (compassLeg.to.coords ?? null)
    : null;
  const compassTargetName = compassLeg
    ? compassBoarding
      ? compassLeg.from.name
      : compassLeg.to.name
    : null;

  /*
    Linker Kartenrand: auf dem Desktop verdeckt die Such-/Begleiter-Spalte die
    linke Seite. Dieselbe Zahl steuert den Karten-Fokus (`leftInset`) UND die
    Mitte des Kompasses — sonst sass er bei schmalen Fenstern hinter dem Blatt.
  */
  const mapLeftInset = !isMobile
    ? companionOpen
      ? 444
      : dreiSpalten && (selected || fareIndex !== null)
        ? 888
        : 444
    : 0;

  /*
    Unterer Kartenrand: mobil deckt das aufgezogene Blatt den unteren Teil.
    Derselbe Wert steuert den Karten-Fokus UND die Mitte des Kompasses, damit
    Ring und Zentrum ueber dem sichtbaren Feld stehen statt hinterm Blatt.
  */
  const mapBottomInset = isMobile
    ? companionOpen
      ? companionSnap === "peek"
        ? Math.round(sheetMaxMobile() * SHEET_SNAP.peek) + 8
        : 0
      : sheetInset
    : undefined;

  /* Oberer Kartenrand: mobil die eingeklappte Suchmaske. */
  const mapTopInset = isMobile ? chromeTop : 0;

  const companionView = (
    <CompanionView
      controller={companion}
      locationOn={locationOn}
      onLocationToggle={() => setLocationOn((an) => !an)}
      // Versteckt: nur per Longpress/Doppeltipp auf denselben Knopf erreichbar.
      onGeofenceToggle={() => setGeofenceRings((an) => !an)}
      onSelectLeg={setCompanionLeg}
      compassOpen={companionCompass}
      onShowCompass={() => {
        /*
          Ausschalten nimmt NUR den Kompass weg: Karte und Blatt bleiben, wo sie
          sind. Vorher zeigte auch das Ausschalten die Karte und zog das Blatt
          auf peek (gemeldet 21.12.) — wer den Ring nur zum Nachsehen aufgemacht
          hatte, verlor so seine Vollansicht.
        */
        if (companionCompass) {
          setCompanionCompass(false);
          return;
        }
        setCompanionLeg(companion.state?.legIndex ?? null);
        setCompanionMap(true);
        /*
          Erst einschalten fragen (iOS erlaubt die Sensor-Abfrage nur aus der
          Geste heraus), dann umschalten.
        */
        deviceHeading.enable();
        setCompanionCompass(true);
        // Mobil nicht schliessen: das Blatt geht auf peek, die Karte bleibt
        // oben sichtbar — wie beim Karten-Knopf.
        if (isMobile) window.setTimeout(() => setCompanionSnap("peek"), 120);
      }}
      onClose={() => {
        setCompanionOpen(false);
        setCompanionMap(false);
        setCompanionCompass(false);
      }}
      onReplan={() => {
        companion.stop();
        setCompanionOpen(false);
        // „Neu planen" heisst: zurueck in die Suche und den aktuellen
        // Suchlauf frisch holen; die Maske steht noch mit Start/Ziel da.
        if (form) void runSearch(form);
      }}
      onShowMap={(coords) => {
        setCompanionLeg(companion.state?.legIndex ?? null);
        setCompanionMap(true);
        focusMapPoint(coords);
        // Mobil nicht schliessen: das Blatt geht auf peek, die Karte bleibt
        // oben sichtbar und wird auf die Etappe eingepasst. Kurz verzoegert,
        // damit ein gleichzeitiges Scroll-/Aufzieh-Ereignis den Zustand nicht
        // wieder auf "full" setzt (gemeldet 18.12.).
        if (isMobile) window.setTimeout(() => setCompanionSnap("peek"), 120);
      }}
    />
  );

  return (
    <AppShell
      messagesOpen={messagesOpen}
      onMessagesToggle={() => {
        /*
          Suchmaske zuklappen, BEVOR das Blatt aufgeht. Sonst oeffnete es gegen
          die sichtbare Maske (mit `noMask` rechnete es nur gegen die Topbar),
          und der Blattkopf lag darunter — auf dem Telefon war der X-Knopf
          dadurch verdeckt.
        */
        if (!messagesOpen) {
          collapseAll();
          setCompanionOpen(false);
        }
        setMessagesOpen((open) => !open);
      }}
      layer={layer}
      onLayerChange={setLayer}
      searchMode={searchMode}
      onSearchModeChange={chooseSearchMode}
      nearbyOnStart={nearbyOnStart}
      onNearbyOnStartChange={chooseNearbyOnStart}
      bearing={mapBearing}
      mapViewMode={mapViewMode}
      onMapViewModeToggle={toggleMapViewMode}
      onNavOpenChange={(offen) => {
        /*
          Kartenbedienung aufgeklappt: die Suchkarte weicht (Wunsch 21.12.) —
          wer die Kartenknoepfe holt, will die Karte sehen, nicht das Formular.
          Derselbe Griff wie beim beruehrten Sheet; Ergebnisse und Karten-Inset
          bleiben unangetastet.
        */
        if (offen) collapseSearchCard();
      }}
      onZoomIn={() => {
        mapInstance?.zoomIn();
      }}
      onZoomOut={() => {
        mapInstance?.zoomOut();
      }}
      onLocate={() => {
        void refreshLocation().then((target) => {
          if (!target || !mapInstance) return;
          const centerOn = (
            mapInstance as unknown as {
              centerOn?: (target: { lat: number; lon: number; zoom?: number }) => void;
            }
          ).centerOn;
          if (centerOn) {
            // Eigener Standort: `LOCATION_FOCUS_ZOOM` (15) — nahe genug fuer den
            // Punkt, weit genug fuer die Umgebung (siehe `mapLayer`).
            centerOn({ ...target, zoom: LOCATION_FOCUS_ZOOM });
          } else {
            mapInstance.easeTo({
              center: [target.lon, target.lat],
              zoom: LOCATION_FOCUS_ZOOM,
              duration: 400,
            });
          }
        });
      }}
      bottomSheetVisible={bottomSheetVisible}
      onPlanJourney={() => {
        /*
          „Jetzt planen“ im Fahrtenbuch: Dialog und offene Overlays zu, dann
          die Suchflaeche aufklappen und den Fokus ins erste Feld setzen.
        */
        setCompanionOpen(false);
        setMessagesOpen(false);
        setTrayOpen(false);
        if (searchMode === "ring") setRingCollapsed(false);
        dismissResults();
        expandSearch();
        /*
          Kurz warten, bis der Dialog unmountet ist und `useDialog` seinen
          Fokus zurueckgegeben hat; erst dann ins Suchfeld springen.
        */
        window.setTimeout(() => {
          document
            .querySelector<HTMLElement>(
              'form[data-search-form] input, [data-testid="ring-search"] button',
            )
            ?.focus();
        }, 50);
      }}
      alertCount={alertCount}
      alert={
        /*
          Warnbanner nur im Hauptbild — nicht ueber den Meldungen (dort steht
          der Text ohnehin) und nicht, wenn ein Detail offen ist (die Karte
          gehoert dann der Route).
        */
        !messagesOpen ? (
          <AlertBanner
            messages={meldungen ?? []}
            onOpen={() => {
              // Wie ueber die Kopfzeile: Maske zu, dann Meldungen auf.
              collapseAll();
              setMessagesOpen(true);
            }}
          />
        ) : null
      }
      companionActive={companionActive}
      companionOpen={companionOpen}
      onCompanionToggle={toggleCompanion}
      map={
        <>
          <MapView
            /*
              Sprache der Karte kommt aus derselben Locale wie die Oberflaeche.
              Ohne sie liest die MapLibre-Variante den Pfad selbst — das ging
              schief, weil sie bei jedem Render aus `window` las, statt aus dem
              Provider (und beim Server-Render gar nicht kann).
            */
            lang={locale}
            onMapReady={setMapInstance}
            onStopPopupOpen={(stop) => {
              setStopPopupSeq((n) => n + 1);
              // AGENTS/README: ein Klick auf den Halt zeigt dessen Steige.
              setMapPlatformStop(stop);
            }}
            vehicleSlot={
              <VehicleOverlay
                map={mapInstance}
                vehiclesOn={vehiclesOn}
                layer={layer}
                stopPopupOpenSeq={stopPopupSeq}
              />
            }
            activeStops={activeStops}
            activeIds={activeIds}
            connection={showCompanionMap ? companionMapRoute : route}
            geofence={geofenceRings ? companionGeofenceValue : null}
            // Zentrieren nur beim ersten Fix bzw. per Knopf (`focusMyLocation`),
            // der Punkt selbst folgt jedem Update (`userLocation`).
            /*
              Abfahrtsmodus zentriert die Start-Haltestelle — aber nur, wenn
              wirklich Abfahrten gezeigt werden. Waehrend einer Verbindungssuche
              steht `departuresMode` kurz auf true (Start gesetzt, Ziel noch
              nicht durchgereicht) und riss die Kamera fuenf Zoomstufen weit auf
              die Haltestelle, obwohl gleich Verbindungen kamen (gemessen 28.10.).
            */
            /*
              Abfahrtsmodus: die Karte schaut auf die Gewaehlte Haltestelle —
              aber nur, solange kein Ziel gesetzt ist UND keine Suche laeuft.
              Beim Tippen des Ziels vergehen Sekunden zwischen "Start gesetzt"
              und "Suche gestartet"; in dieser Luecke feuerte der Fokus und riss
              die Kamera auf die Haltestelle (gemessen 28.10.).
            */
            /*
              Reihenfolge mit Absicht: ein getippter Kartenpunkt hat Vorrang vor
              dem (aelteren) Standort — und beide werden geloescht, sobald eine
              Haltestelle gewaehlt wird. Sonst sprang die Karte beim Antippen
              einer Haltestelle zum zuletzt eingegebenen Kartenpunkt (28.10.).
            */
            /*
              Im Abfahrtsmodus gehoert die Kamera der gewaehlten Haltestelle.
  
              Die frueher hier stehende Bedingung `!showResult` stammte aus der
              Suche nach dem ausgebliebenen Zoom — sie schloss aber genau den
              Fall aus, den sie reparieren sollte: `onTriggered` setzt
              `showResult` fuer JEDEN Suchlauf, also lief der Fokus nie
              (gemessen 30.10.: Kamera blieb bei z13, waehrend das Abfahrtsblatt
              aufging). `route` und `sucheLaeuft` reichen als Ausschluss.
            */
            focusPoint={
              departuresMode && !route && !sucheLaeuft
                ? form?.from?.coords ?? null
                : (mapPoint ?? focusMyLocation)
            }
            /*
              Jeder neue Punkt ist ein eigener Fokus-Lauf; ein ueberholter Timer
              darf die Kamera nicht mehr holen.
  
              `form.from` gehoert mit hinein: waehlt man in der Suchmaske eine
              Haltestelle als Start, ist `mapPoint` null und `focusMyLocation`
              meist schon verbraucht — der Token bliebe gleich und der Fokus liefe
              nie (gemeldet 30.10.). Mit der Haltestellen-ID im Token zoomt die
              Karte bei jeder neuen Start-Haltestelle hin.
            */
            focusToken={
              departuresMode && !route && !sucheLaeuft
                ? `stop:${form?.from?.id ?? ""}`
                : (mapPoint ?? focusMyLocation)
            }
            /*
              Beide Felder gefuellt heisst: Verbindungssuche laeuft. Der Fokus
              darf dann nicht mehr zentrieren, auch nicht mit laufendem Timer.
            */
            sucheLaeuft={sucheLaeuft}
            // Eigener Standort: eigener Pane, damit der Punkt auch bei
            // gedämpften Haltestellen (Route aktiv) sichtbar bleibt.
            userLocation={
              companionActive && companionTracking
                ? (companionPositionCoords ?? myLocation)
                : myLocation
            }
            followUserLocation={companionActive && companionTracking}
            // Tipp auf den eigenen Punkt: Standort als Start (gleicher Weg wie
            // der GPS-Knopf), nicht ein Kartenpunkt. Kein Folgemodus mehr — der
            // rote Ring war nur dessen Anzeige und hat nie zuverlaessig funktioniert.
            onUserLocationPick={() => void locate("start")}
            /*
              Zoom je Fokus, passend zu `focusPoint`:
              - Haltestelle: `STOP_FOCUS_ZOOM` (16) — so nah, dass die Steige
                sichtbar sind (`platform-*` ab z15).
              - eigener Standort: `LOCATION_FOCUS_ZOOM` (15) — eine Stufe weiter,
                damit mehr Umgebung zu sehen ist. Gilt auch, wenn im
                Abfahrtsmodus der eigene Standort als Start gewaehlt ist.
              - Kartenpunkt: KEINE eigene Stufe (`null`) — nur verschieben,
                der Nutzer behaelt seinen Zoom.
            */
            focusZoom={
              departuresMode && !route && !sucheLaeuft
                ? form?.from?.kind === "location"
                  ? LOCATION_FOCUS_ZOOM
                  : STOP_FOCUS_ZOOM
                : mapPoint
                  ? null
                  : focusMyLocation
                    ? LOCATION_FOCUS_ZOOM
                    : null
            }
            bearing={mapBearing}
            rotationLocked={mapViewSpec.rotationLocked}
            // Einmalig: danach vergessen, sonst springt die Karte beim Leeren der
            // Felder wieder auf den eigenen Standort.
            onFocusDone={consumeFocusMyLocation}
            /*
              Kartenzustand nach aussen sichtbar (Mittelpunkt, Zoom). Ohne ihn
              laesst sich von aussen nicht pruefen, ob ein Fokus angekommen ist —
              die Kamera laeuft in MapLibre als Animation, und der Zustand steht
              erst am Ende fest.
            */
            onCameraChange={(camera) => {
              (window as unknown as { __cam?: typeof camera }).__cam = camera;
            }}
            /*
              Haltestellen nach aussen: MapLibre malt sie in WebGL, im DOM gibt es
              sie nicht. E2E-Specs (und wer sonst pruefen will) bekommen hier den
              echten Satz — inklusive Bildschirmposition, sofern die Karte sie
              projizieren kann.
            */
            onStopsChange={(stops) => {
              (window as unknown as { __stops?: unknown }).__stops = stops;
            }}
            /*
              Treffer eines Kartenklicks nach aussen. Die Karte malt in WebGL —
              ein Test kann nicht nachsehen, ob an einem Punkt ein Halt lag. Hier
              steht es: `stops` leer heisst „Klick auf freie Flaeche".
            */
            onPointClick={(hit) => {
              (window as unknown as { __hit?: unknown }).__hit = hit;
            }}
            // Detail offen (peek) -> Route einmal neu einpassen.
            sheetState={selected || showCompanionMap ? "detail" : "list"}
            // Tipp auf eine Etappe: genau diesen Abschnitt zeigen.
            focusedLegIndex={
              showCompanionMap
                ? (companionLeg ?? companion.state?.legIndex ?? null)
                : focusedLegIndex
            }
            /*
              Offene Abfahrt: die echte Fahrspur dieser Fahrt zeigen (EFAs
              komplette Haltestellensequenz mit Geometrie).
            */
            tripRun={tripRun}
            tripStopId={selectedDeparture?.stopId ?? null}
            /*
              Abfahrten einer Haltestelle: deren Steige gehören auf die Karte,
              auch ohne Popover (es gibt hier keins).
            */
            /*
              Steige: die gewählte Abfahrts-Haltestelle hat Vorrang, sonst die
              zuletzt angetippte Haltestelle (Popover). Beides zeigt immer nur
              EINE Haltestelle — die Karte bleibt ruhig.
            */
            platformStop={departuresMode ? toMapStop(form?.from) : mapPlatformStop}
            layer={layer}
            /*
              Klick auf die freie Karte: von dort die naechsten Haltestellen
              suchen.
  
              Mobil in ZWEI Stufen: der erste Tipp holt nur die Karte nach vorn
              (Maske zu, Sheets auf peek) — man tippt oft nur, um die Karte zu
              sehen. Erst wenn die Karte schon frei liegt, sucht der naechste
              Tipp von dieser Stelle. Am Desktop entfaellt das: dort ist die
              Karte immer sichtbar.
            */
            onMapClick={(point) => {
              /* Detail- oder Abfahrts-Sheet offen? Erst schliessen, keinen
                 neuen Punkt setzen — der naechste Klick setzt dann einen Punkt
                 (31.10.). */
              if (detailOpen) {
                backToList();
                return;
              }
              if (!isMobile) {
                searchNearbyAt(point);
                return;
              }
              const karteFrei = searchCompact && listSnap === "peek";
              if (!karteFrei) {
                // Erster Tipp holt nur die Karte nach vorn — auch beim Ring.
                collapseAll();
                setRingCollapsed(true);
                return;
              }
              searchNearbyAt(point);
            }}
            /*
              Schlichtes Tippen auf die freie Karte (kein Halt, kein offenes
              Popup): die mobil aufgeklappte Suchmaske schliesst. Zweiter Weg
              neben dem Pfeil unten an der Maske (Wunsch 01.12.).
            */
            onMapTap={() => {
              if (!isMobile) return;
              // Auch der offene Ring wird zur Zeile (Wunsch 17.12.).
              collapseAll();
              setRingCollapsed(true);
            }}
            /*
              Haltestelle antippen: Maske zu UND Liste weg — auf der Karte bleibt
              dadurch Platz fuer Popover und Steige (Ivan: „damit haben wir mehr
              Platz auf der Karte").
            */
            onStopClick={() => {
              if (!isMobile) return;
              /*
                Haltestelle antippen: Maske (beide Varianten) und Liste zu, damit
                Halt samt Popup im freien Kartenfeld zentriert werden kann
                (Wunsch 17.12.). Anders als das X leert dieser Weg das Formular
                nicht — die Eingaben bleiben fuer den naechsten Versuch stehen.
              */
              collapseAll();
              dismissResults();
              setRingCollapsed(true);
            }}
            bottomInset={mapBottomInset}
            topInset={mapTopInset}
            /*
              Desktop: links liegt die Suchspalte (420 px + 24 px Rand).
  
              Drei Spalten (Detail rechts daneben, Preise daneben) gibt es erst ab
              1332 px — dann beginnt die Karte hinter BEIDEN Spalten: 888 =
              Suchspalte + Detail (420) + Abstand.
  
              Darunter steht nur eine Spalte neben der Karte: Detail bzw. Tarife
              nehmen den Platz der Liste ein (siehe unten). Der Rand bleibt
              deshalb bei 444. Vorher stand hier unbedingt 888; bei 900 px
              Fensterbreite blieben 12 px Karte, die Kamera rechnete mit einem
              12-px-Ausschnitt und flog nach Zuerich (gemeldet 07.12.).
            */
            leftInset={mapLeftInset}
            onSetStop={(kind, stop) => setStop(kind, stop)}
          />
          {/*
            Kompass ueber der Karte: Rose mit den Himmelsrichtungen und ein Pfeil
            zum naechsten Halt. Liegt in der Kartenebene (`z-0`), also unter den
            Blaettern — auf peek bleibt er oben frei sichtbar.
          */}
          {companionCompass && companionOpen ? (
            <CompanionCompass
              heading={deviceHeading.heading}
              denied={deviceHeading.denied}
              mapBearing={mapBearing}
              leftInset={mapLeftInset}
              topInset={mapTopInset}
              bottomInset={mapBottomInset ?? 0}
              position={companion.position}
              targetCoords={compassTarget}
              targetName={compassTargetName}
              onClose={() => setCompanionCompass(false)}
            />
          ) : null}
        </>
      }
    >
      {/*
        Ein-/Austritt wie bei Liste und Detail. `SheetStage` haelt den letzten
        Inhalt kurz im Baum, damit `fp-sheet-out` laeuft.
      */}
      {/*
        Meldungen ueber der Karte (Wunsch 31.10.: „geht nicht ganz nach oben").

        Stand hier im normalen Fluss, also in der Overlay-Ebene der Karte
        (`z-10`) — die Zoomknoepfe der Karte (`z-30`) lagen darueber. Jetzt in
        der festen Ebene `z-40`: ueber Kartenbedienung, unter Popover und
        Menues (`z-50`).
      */}
      {/*
        Auf dem Desktop beginnt die Ebene unter der Kopfzeile. Vorher lag der
        Schliessen-Knopf der Meldungen auf y=28 und wurde vom `z-30`-Header
        ueberdeckt (gemessen 28.11.); die Liste war nicht schliessbar.
      */}
      <div className="pointer-events-none fixed inset-0 z-40 md:top-[var(--bar-height)]">
        <SheetStage offen={messagesOpen}>
          {({ state }) =>
            state && (
              <div data-sheet-state={state}>
                <MessageList onClose={() => setMessagesOpen(false)} />
              </div>
            )
          }
        </SheetStage>
      </div>
      {/*
        Diese Ebene deckt die ganze Karte ab und ist grundsätzlich
        klickdurchlässig. Nur ihre Kinder (`[data-map-overlay]` an Suchkarte
        und Sheets) fangen Klicks — sonst wäre die Karte tot.
      */}
      <div
          ref={stageRef}
          className="pointer-events-none relative h-full"
          data-search-open={isMobile && !searchCompact ? "true" : "false"}
        >


          <>
              {/*
                Desktop: Suchkarte und Ergebnisliste in EINER Spalte untereinander.
                Der Abstand entsteht damit im Layout statt aus einer Messung — die
                Liste kann die Maske nicht mehr überdecken.
                Mobil: Suchmaske oben (zugeklappt), Sheets unten — sie
                überdecken sich nicht.
              */}
              <div
                className={cn(
                  // `md:flex` erst ohne Begleiter: sonst ueberstimmt die
                  // Desktop-Anzeige das `hidden` und die Suche bleibt sichtbar.
                  "md:absolute md:left-6 md:top-4 md:bottom-4 md:w-[420px] md:min-h-0 md:flex-col md:gap-3",
                  companionOpen ? "hidden" : "md:flex",
                )}
              >
                {/*
                  Bei offenen Meldungen ist die Suchmaske komplett aus (Wunsch
                  31.10.): die Meldungen nehmen den ganzen Blattbereich ein,
                  ein halb sichtbares Formular darueber waere nur im Weg. Das
                  Ausblenden statt Deaktivieren ist auch die ehrlichere Loesung
                  fuer Screenreader: nicht vorhanden statt „deaktiviert".
                */}
                {!messagesOpen ? (
                <div ref={searchCardRef} className="w-full p-2 md:p-0">
                  {/*
                    Das weisse Panel bleibt stehen; nur der Inhalt darin wischt.
                    Beschnitten wird nur waehrend der Geste/Animation, damit
                    Vorschlagslisten im Normalzustand ueber die Karte ragen
                    duerfen.
                  */}
                  <div
                    data-testid="search-panel"
                    className={cn(
                      "relative w-full rounded-[var(--radius-sheet)] bg-[var(--surface)] shadow-[var(--shadow-sheet)]",
                      (modeSwitched || modeSwipe.dragging || modeSwipe.settling) &&
                        "overflow-hidden",
                    )}
                  >
                    <div
                      key={searchMode}
                      data-mode={searchMode}
                      data-dir={modeDirection}
                      {...{ [MAP_OVERLAY]: "" }}
                      {...modeSwipe.bind}
                      style={modeSwipe.style}
                      onAnimationEnd={(event) => {
                        if (event.target === event.currentTarget) setModeSwitched(false);
                      }}
                      className={cn(
                        "pointer-events-auto touch-pan-y transition-transform duration-[var(--motion-base)] ease-[var(--ease-out)]",
                        modeSwitched && "fp-mode-in",
                        modeSwipe.dragging && "transition-none",
                      )}
                    >
                    {searchMode === "ring" ? (
                      <RingSearch
                        here={ringHere}
                        /* Zuklappen NUR wenn eine Suche angezeigt wird — nicht beim
                           Start-Ortungs-Collapse (der den Ring sonst sofort zuklappt). */
                        compact={ringCompact}
                        /* Zugeklappt bleiben Start/Ziel eingekreist und verbunden. */
                        fromId={form?.from?.id ?? null}
                        toId={form?.to?.id ?? null}
                        /*
                          Die Halte selbst mitgeben: „Uhrzeit/Filter
                          geaendert" sucht damit auch dann neu, wenn Start
                          oder Ziel nicht am Ring liegt (aus Maske/Karte).
                        */
                        fromStop={form?.from ?? null}
                        toStop={form?.to ?? null}
                        onExpand={() => {
                          setRingCollapsed(false);
                          expandSearch();
                        }}
                        onSwitchMode={() => chooseSearchMode("mask")}
                        onTrayOpen={handleTrayOpen}
                        onShowMask={() => chooseSearchMode("mask")}
                        /* Doppeltipp auf einen Kreis: Abfahrten von dort. */
                        /* Mitte noch unbekannt: erneut orten statt suchen. */
                        onLocateHere={() => void refreshLocation()}
                        locationError={locationError}
                        onDepartures={(stop, suche) => {
                          const value = {
                            from: stop,
                            to: null,
                            via: null,
                            date: suche.date,
                            time: suche.time,
                            arrival: suche.arrival,
                            options: suche.options,
                          };
                          changeForm(value);
                          onTriggered(false);
                        }}
                        onSearch={(from, to, suche) => {
                          /* Uhrzeit und Filter aus der Schnellwahl gelten. */
                          const value = {
                            from,
                            to,
                            via: null,
                            date: suche.date,
                            time: suche.time,
                            arrival: suche.arrival,
                            options: suche.options,
                          };
                          changeForm(value);
                          runSearch(value, false);
                        }}
                        /* Verkehrsmittelfilter: mit dem aktuellen Start/Ziel
                           sofort neu suchen, wie in der Maske. */
                        onOptionsChange={(suche) => {
                          if (!form?.from) return;
                          const value = {
                            from: form.from,
                            to: form.to ?? null,
                            via: form.via ?? null,
                            date: suche.date,
                            time: suche.time,
                            arrival: suche.arrival,
                            options: suche.options,
                          };
                          changeForm(value);
                          runSearch(value, false);
                        }}
                      />
                    ) : (
                    <SearchSheet
                    // Kontrolliert: was in form steht, steht in den Feldern.
                    initial={form ?? undefined}
                    onChange={changeForm}
                    onSubmit={runSearch}
                    onTriggered={onTriggered}
                    onTriggeredStill={onTriggeredStill}
                    /* Uhrzeit oder Filter offen: Sheets weg, Maske hat den Platz. */
                    onTrayOpen={handleTrayOpen}
                    onSwitchMode={() => chooseSearchMode("ring")}
                    onLocate={locate}
                    /*
                      X im Startfeld: Karte zurueck auf den eigenen Standort.
                      Ohne diesen Weg blieb sie auf der alten Haltestelle stehen
                      (gemeldet 30.10.).
                    */
                    onClearStart={backToMyLocation}
                    /*
                      Welches Feld zuletzt beruehrt wurde, entscheidet beim
                      naechsten Kartenpunkt, wohin er geht (Wunsch 31.10.).
                    */
                    onFeldWechsel={(feld) => merkeFeld(feld)}
                    locating={locating}
                    locationError={locationError}
                    compact={maskCompact}
                    // Tipp auf die Maske: aufklappen, Sheets auf peek.
                    // Zuklappen laeuft ueber den Tipp auf die Karte.
                      onExpandRequest={expandSearch}
                    />
                    )}
                    </div>
                    {/*
                      Der Indikator liegt ausserhalb des gewischten Inhalts im
                      festen Panel: er bleibt stehen, waehrend die Maske
                      darueber hin und her gleitet.
                    */}
                    {searchExpanded ? (
                      <SearchModeIndicator
                        mode={searchMode}
                        onSwitch={() =>
                          chooseSearchMode(searchMode === "ring" ? "mask" : "ring")
                        }
                      />
                    ) : null}
                  </div>
                </div>
                ) : null}

              {showResult && search.isError && (
                <div className="absolute right-4 top-16 z-30 max-w-sm rounded-[var(--radius-card)] border border-[var(--cancel)] bg-[var(--delay-soft)] px-4 py-3 text-sm text-[var(--cancel)]">
                  {(search.error as Error).message}
                </div>
              )}

              {/* Auch während der Abfrage offen: dann steht die Skizzenkarte
                  im Sheet, statt dass die Fläche erst mit der Antwort erscheint. */}
              {/*
                Meldungen liegen über allem: solange sie offen sind, bleiben die
                anderen Sheets weg (sonst schaut unten eine zweite Karte hervor).
              */}


                {/*
                  Tarif-Sheet: oeffnet aus der Preisspalte einer Verbindung.
                  Zeigt alle Tarife dieser Verbindung und die Wahl, welcher
                  kuenftig in der Trefferzeile steht.
                */}
                <SheetStage offen={fareIndex !== null && Boolean(fareConnections[0])}>
                  {({ state }) =>
                    state && (
                  /*
                    Mobil: Bottom-Sheet ueber der Seite (der FareSheet bringt
                    das mit). Desktop: gar nicht hier rendern — das Blatt steht
                    in der rechten Spalte beim Detail, siehe `fareSheetDesktop`.
                  */
                  <div className="pointer-events-auto md:hidden" data-sheet-state={state}>
                    <FareSheet
                      tickets={fares.byIndex[0] ?? []}
                      choice={fareChoice}
                      onSheetTouch={collapseSearchCard}
                      onChoice={(next) => {
                        setFareChoice(next);
                        writeFareTicket(next);
                      }}
                      title={`${fareConnections[0].depart ?? ""} – ${fareConnections[0].arrive ?? ""}`}
                      onClose={closeFares}
                    />
                  </div>
                    )
                  }
                </SheetStage>

              {!messagesOpen && (showResult || startupNearby) && (search.data || departuresShown || search.isPending) && (
                <DragSheet
                  {...{ [MAP_OVERLAY]: "" }}
                  snap={listSnap}
                  onSheetTouch={collapseSearchCard}
                  // Griff wie in den Details: die Lasche ist auch die Ziehfläche
                  // und die sichtbare Einladung, das Sheet aufzuziehen.
                  handle
                  onSnapChange={(snap) => {
                    if (!isMobile) return;
                    if (!selected) onSnapChange(snap);
                  }}
                  // Am Griff gezogen: Stufe übernehmen (Liste + Karten-Inset),
                  // Sheet schließt und die Suche bleibt zu.
                  onSnapSettled={settleList}
                  className={cn(
                    "z-30 gap-3 p-0 md:max-h-min md:p-0",
                    /*
                      Desktop: fließt in der Spalte, bekommt aber eine
                      Höhenbegrenzung. Vorher wuchs die Liste mit dem Inhalt
                      über den Viewport hinaus und wurde am Fensterrand
                      abgeschnitten, ohne eigenen Scroller.
                    */
                    /*
                      Desktop: Hoehe relativ zur Spalte (die ist oben UND unten
                      begrenzt). Vorher rechnete hier `100dvh - 4rem` ab der
                      Fensterkante — das Sheet begann aber erst unter der
                      Suchkarte und lief deshalb unten aus dem Bild.
                    */
                    "md:relative md:!h-auto md:max-h-full md:min-h-0",
                    // Mobil: offene Details legen sich über die Liste.
                    // `invisible` statt `hidden`: die Liste behält ihre Geometrie,
                    // dadurch kann sie beim Schließen nicht „aufploppen“.
                    /*
                      Detail offen: die Liste macht Platz. Mobil bleibt sie
                      unsichtbar stehen (siehe oben, `invisible` statt
                      `hidden`), damit sie beim Zurückgehen nicht aufploppt;
                      Desktop bekommt an ihrer Stelle das Detail.
                    */
                    detailOpen && isMobile && "invisible",
                    /*
                      Uhrzeit- oder Filterfeld offen: auch die Liste tritt ganz
                      weg (Wunsch 17.12.). `invisible` statt `hidden`, damit sie
                      beim Zuklappen nicht neu aufploppt.
                    */
                    trayOpen && isMobile && "invisible",
                    // Filter offen: auch die Liste tritt weg (nur das Filterblatt bleibt).
                    
                    // Desktop: die Filterflaeche steht an dieser Stelle.
                    
                    /*
                      Unter 1332 px ist nur EIN Platz neben der Karte. Dort
                      tritt das Detail (oder das Tarif-Blatt) an die Stelle der
                      Liste, statt sich daneben zu quetschen und die Karte auf
                      12 px zu reduzieren (gemeldet 07.12.).
                    */
                    !isMobile && !dreiSpalten && (detailOpen || sheetPraesent || fareIndex !== null) && "hidden",
                  )}
                >
                  {/*
                    Mobil keine Zwischenschicht (sonst rutscht die Kopfzeile um den
                    Griff-Abstand nach unten); Desktop braucht sie für die Spalte.
                  */}
                  <div className="contents md:flex md:h-full md:min-h-0 md:w-full md:flex-col md:gap-3">
                    <ConnectionList
                      origin={form?.from?.name ?? search.data?.origin ?? (startupNearby ? t("results.nearby") : null)}
                      destination={form?.to?.name ?? search.data?.destination ?? null}
                      connections={connections}
                      departures={departuresShown ? nearbyDepartures : null}
                      departuresSingleStop={isStopPick}
                      shareStop={form?.from?.coords ? form.from : null}
                      originIsLocation={form?.from?.kind === "location"}
                      destinationIsLocation={form?.to?.kind === "location"}
                      departuresLabel={form?.arrival ? t("results.arrivals") : t("results.departures")}
                      departuresUpdatedAt={nearbyUpdatedAt}
                      autoReload={autoReload}
                      onAutoReloadChange={changeAutoReload}
                      /*
                        Erst aufklappen, dann antippen: bei kleiner Liste (peek)
                        zieht der Tipp das Sheet auf; den Verlauf oeffnet die
                        Zeile erst beim naechsten Tipp. Die Entscheidung faellt
                        in `selectDeparture` (Aufzieh-Zeitpunkt).
                      */
                      onSelectDeparture={selectDeparture}
                      departuresFetching={nearbyFetching}
                      selectedIndex={active?.index ?? null}
                      onSelect={selectConnection}
                      onClose={() => {
                        /*
                          X heisst "zu UND zurueck auf Anfang" (Wunsch 17.12.):
                          Formular leert sich in `closeResults`, hier klappt
                          zusaetzlich die Schnellwahl wieder auf — sonst bliebe
                          sie als schmale Leiste mit der alten Kette stehen.
                        */
                        setRingCollapsed(false);
                        closeResults();
                      }}
                      /*
                        Im Abfahrtsmodus gibt es keine Verbindungssuche zum
                        Wiederholen — dort lädt der Knopf die Abfahrten neu.
                        Vorher lief er in beiden Fällen auf runSearch und tat
                        bei Abfahrten nichts.
                      */
                      onRefresh={() => {
                        if (departuresShown) {
                          void refetchNearby();
                          return;
                        }
                        if (form) runSearch(form);
                      }}
                      onPage={goPage}
                      paging={search.isPending && !search.isIdle}
                      isLoading={search.isPending && connections.length === 0}
                      /*
                        GPS-Ortung braucht oft ein paar Sekunden. Während sie
                        läuft, zeigt die Liste die Skeleton-Zeilen statt eines
                        leeren Sheets — so sieht man, dass etwas passiert.
                      */
                      locating={Boolean(locating)}
                      loadingLabel={form?.arrival ? t("results.searchingArrivals") : t("results.searching")}
                    />
                  </div>
                </DragSheet>
              )}
              </div>

              {/*
                Desktop: das Detail steht direkt rechts NEBEN der Such-/Listen-
                spalte (nicht am Bildschirmrand). Die Listenspalte endet bei
                444 px (24 Rand + 420); 12 px Abstand buendig dazu => 456 px.
                Die Oberkante kommt aus der Messung (`listTop`) — sonst stünde
                das Detail höher als die Liste, neben der es steht.
              */}
              {(detailOpen || sheetPraesent) && !isMobile && !messagesOpen && (
                <div
                  data-sheet-state={detailOpen ? "open" : "exit"}
                  /*
                    Der Filter nimmt den Platz der Liste ein — das Detail daneben
                    muss mit verschwinden, sonst stehen zwei Flaechen nebeneinander,
                    die nichts miteinander zu tun haben.
                  */
                  className={cn(
                    /*
                      Unter 1332 px steht nur diese eine Spalte neben der Karte:
                      Das Detail tritt an die Stelle der Liste (24 px), die
                      Karte beginnt bei 444. Ab 1332 px steht es rechts daneben
                      (456) und die Karte beginnt erst hinter beiden (888).

                      `left` kommt deshalb aus dem Style, nicht aus einer
                      Tailwind-Klasse: dieselbe Zahl steuert den Karten-Inset,
                      und zwei Quellen liefen hier schon einmal auseinander.
                    */
                    "absolute w-[420px] max-w-[calc(100vw-480px)] min-w-0",
                    /*
                      Der Filter nimmt den Platz der Liste ein — das Detail daneben
                      muss mit verschwinden, sonst stehen zwei Flaechen nebeneinander,
                      die nichts miteinander zu tun haben.
                    */
                    "z-30",
                    /*
                      `1331`: bei exakt 1332 px passen alle drei Spalten (siehe
                      Rechnung oben), erst darunter muss das Detail weichen.
                    */
                    fareIndex !== null && "max-[1331px]:hidden",
                  )}
                  style={
                    listTop != null
                      ? { left: dreiSpalten ? 456 : 24, top: listTop }
                      : { left: dreiSpalten ? 456 : 24, top: "var(--sheet-gap-top)" }
                  }
                >
                  {/*
                    `md:h-full` + `flex`: der Inhalt (Sheet) ist `h-full` und
                    braucht einen Elternteil mit FESTER Hoehe. Mit `maxHeight`
                    allein bekam er eine unbegrenzte Hoehe, wuchs mit dem Inhalt
                    und der innere `overflow-y-auto` des SheetBody griff nie —
                    Detail und Haltestellenfolge liessen sich nicht scrollen.

                    Radius und Schatten zeichnet die Karte selbst (`Sheet`),
                    nicht dieser Container. Vorher lag hier beides zusaetzlich:
                    im Dunkelmodus ergab das einen doppelten, wuchtigen Schatten,
                    und bei abgeschnittener Breite blieb ein leerer Rahmen mit
                    Schatten stehen (gemeldet 07.12.).
                  */}
                  <div
                    className="flex h-full min-w-0 flex-col"
                    style={
                      listTop != null
                        ? { height: `calc(100dvh - ${listTop}px - var(--sheet-bottom-gap))` }
                        : { height: "var(--sheet-max-desktop)" }
                    }
                  >
                    {railImBaum}
                  </div>
                </div>
              )}

              {/*
                Desktop: das Tarif-Sheet steht rechts NEBEN dem Detail, nicht im
                linken Spaltenfluss. Dort bezieht sich `absolute` auf den
                Container, und das Blatt landete ueber der Suchkarte.

                Ab 1332 px: eigene Spalte bei 888 px (Liste 24–444,
                Detail 456–876, Preise 888–1308).
                Darunter: keine dritte Spalte mehr — das Tarif-Sheet uebernimmt
                den Platz des Details bei 456 px und das Detail wird ausgeblendet
                (siehe oben). Vorher stand es fest bei 888 und wurde per
                `max-w-[calc(100vw-912px)]` auf 68 px zusammengedrueckt; der
                Inhalt lief darueber hinaus und war rechts abgeschnitten
                (gemeldet 07.12., gemessen bei 980 px).
              */}
              {fareIndex !== null && fareConnections[0] && !isMobile && (
                <div
                  /*
                    `bottom-4` statt nur `top` + `maxHeight`: das Blatt darin ist
                    `h-full` und braucht einen Elternteil mit fester Hoehe, sonst
                    waechst es mit dem Inhalt und laeuft unten heraus.
                  */
                  /*
                    Breite wie die Detailspalte: 420 px, hoechstens
                    `100vw - 480px` (24 Rand + 420 Liste + 12 Abstand + 24 Rand),
                    damit nichts aus dem Fenster laeuft. `min-w-0` in der Kette
                    laesst die Karte schrumpfen und den Text kuerzen.
                  */
                  className={cn(
                    "absolute bottom-4 w-[420px] max-w-[calc(100vw-480px)] min-w-0 flex flex-col",
                    messagesOpen ? "md:hidden" : "z-30",
                  )}
                  /*
                    Oberkante und Hoehe vom Detail uebernehmen, nicht vom
                    Suchkarten-Abstand: `--sheet-gap-top` ist 4rem (64 px), das
                    Detail beginnt aber erst bei `listTop` (gemessen, je nach
                    Suchkarte 100–140 px). Mit `top: 4rem` stand das Tarif-Sheet
                    sichtbar hoeher als das Detail daneben.

                    `left` wie beim Detail: unter 1332 px nimmt das Blatt den
                    Platz der Liste ein (24), ab 1332 px die dritte Spalte (888).
                  */
                  style={
                    listTop != null
                      ? {
                          left: dreiSpalten ? 888 : 24,
                          top: listTop,
                          height: `calc(100dvh - ${listTop}px - var(--sheet-bottom-gap))`,
                        }
                      : {
                          left: dreiSpalten ? 888 : 24,
                          top: "var(--sheet-gap-top)",
                          height: "var(--sheet-max-desktop)",
                        }
                  }
                >
                  {/*
                    Nur Positions-/Groessen-Container. Radius und Schatten
                    zeichnet die Karte (`Sheet`) — vorher lag beides doppelt
                    hier und an der Karte (gemeldet 07.12.).
                  */}
                  <div className="flex min-h-0 min-w-0 flex-1 flex-col">
                    <FareSheet
                      tickets={fares.byIndex[0] ?? []}
                      choice={fareChoice}
                      onSheetTouch={collapseSearchCard}
                      onChoice={(next) => {
                        setFareChoice(next);
                        writeFareTicket(next);
                      }}
                      title={`${fareConnections[0].depart ?? ""} – ${fareConnections[0].arrive ?? ""}`}
                      onClose={closeFares}
                    />
                  </div>
                </div>
              )}

              {/*
                Detail ausblenden, solange die Preise offen sind: beide teilen
                sich den Bottom-Bereich, das Tarif-Sheet liegt mit `z-40`
                darueber. Ohne diese Bedingung stand das Detail sichtbar
                daneben/darunter (gemeldet 30.10.).
              */}
              {(detailOpen || sheetPraesent) && isMobile && !messagesOpen && fareIndex === null && (
                /*
                  Wrapper nur fuer den Uebergang. Das Blatt ist `fixed`, ein
                  `transform` hier wuerde es auf den Wrapper beziehen und
                  verschieben — daher nur Opacity. Und kein `display: contents`:
                  ohne eigenen Kasten gibt es nichts zu animieren.
                */
                <div data-sheet-state={detailOpen ? "open" : "exit"} className={trayOpen && isMobile ? "hidden" : undefined}>
                  {/* Feste Höhe statt max-h: die Rail (h-full) braucht einen
                      begrenzten Elternteil, sonst wächst sie über den Viewport. */}
                    <DragSheet
                      {...{ [MAP_OVERLAY]: "" }}
                      snap={detailSnap}
                      onSheetTouch={collapseSearchCard}
                      onSnapChange={onSnapChange}
                      onSnapSettled={settleDetail}
                    >
                      {railImBaum}
                    </DragSheet>
                </div>
              )}

            </>

        </div>

      {/*
        Fahrtbegleiter: eigene Vollansicht statt Leiste. Auf dem Desktop nimmt
        sie die Stelle der Suchspalte ein (die Karte bleibt rechts sichtbar),
        mobil die ganze Flaeche unter der Kopfzeile. Der Eintrag in der
        Kopfzeile oeffnet und schliesst sie.
      */}
      {companionOpen ? (
        isMobile ? (
          <DragSheet
            snap={companionSnap}
            onSheetTouch={collapseSearchCard}
            onSnapChange={setCompanionSnap}
            onSnapSettled={setCompanionSnap}
            noMask
            handle
            className="z-40"
          >
            {/* Der Griff ist ein eigenes Flex-Kind; `flex-1` gibt dem Sheet
                genau die Resthoehe, sonst ragte es um die Griffhoehe hinaus. */}
            <div className="flex min-h-0 flex-1 flex-col">{companionView}</div>
          </DragSheet>
        ) : (
          <div className="pointer-events-none absolute inset-0 z-40">
            <div
              {...{ [MAP_OVERLAY]: "" }}
              className="pointer-events-auto absolute bottom-4 left-6 top-4 flex w-[420px] max-w-[calc(100vw-480px)] min-h-0 min-w-0 flex-col"
            >
              {companionView}
            </div>
          </div>
        )
      ) : null}

    </AppShell>
  );
}
