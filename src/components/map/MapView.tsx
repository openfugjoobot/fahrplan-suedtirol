"use client";

import { useEffect, useRef, useState } from "react";
import { useT, useLocale } from "@/i18n/provider";
import { createRoot, type Root } from "react-dom/client";
import type { Layer as LeafletLayer, LayerGroup, Map as LeafletMap, Marker, MarkerClusterGroup } from "leaflet";
import {
  LAYERS,
  PAN_DEBOUNCE_MS,
  STOPS_ZOOM,
  ZWISCHENHALTE_ZOOM,
  LINE_PANE,
  LINE_PANE_OUTLINE,
  LINE_PANE_STOPS,
  LINE_Z,
  LINE_Z_OUTLINE,
  LINE_Z_STOPS,
  dotIcon,
  motColorValue,
  parsePath,
  linienStile,
  token,
  zwischenhaltStil,
  type Layer,
} from "./mapLayer";
import { parseCoords } from "@/lib/coords";
import type { Connection } from "@/domain/connection";
import type { TripRun } from "@/domain/departure";
import type { MapStop } from "./toMapStops";
import { motKindForLeg } from "@/components/ui/mot";
import { loadStopsInBounds, type Bounds } from "./useMapStops";
import {
  ACTIVE_PANE,
  ACTIVE_PANE_Z,
  PLATFORM_MIN_ZOOM,
  PLATFORM_PANE,
  PLATFORM_PANE_Z,
  drawPlatforms,
} from "./platforms";
import { usePlatforms } from "@/hooks/usePlatforms";
import { StopPopupCard } from "./StopPopupCard";
import { flyToStrip, flyDuration, nearestPathIndex, reducedMotion, visibleStrip, FLY, LEG_MAX_ZOOM, ROUTE_MAX_ZOOM } from "./strip";
import { fitPadding, focusX, clampBottomInset, type Box } from "./fitPadding";
import { isNegligible, panDelta, popupCenterTarget, stopTargetY } from "./popupPosition";
import { markMove, useMoveLog } from "./moveLog";
import { cn } from "@/lib/cn";


type LayerRef = LeafletLayer & { bringToBack?: () => void };

/** Popover-Breite (px) — gebunden an `maxWidth` unten und an die Messung. */
const POPUP_MAX_WIDTH = 280;

/** Leaflets `Point` als `Box` — die Einpass-Rechnung braucht nur Breite/Höhe. */
function boxOf(map: LeafletMap): Box {
  const size = map.getSize();
  return { width: size.x, height: size.y };
}

interface MapViewProps {
  activeStops: MapStop[];
  activeIds?: Array<string | null | undefined>;
  connection?: Connection | null;
  layer?: Layer;
  onSetStop?: (kind: "start" | "target", stop: MapStop) => void;
  /** Klick/Tipp auf die freie Karte (nicht auf einen Marker). */
  onMapClick?: (point: { lat: number; lon: number }) => void;
  /** Haltestelle angetippt: mobil wie ein Kartenklick (Maske zu). */
  onStopClick?: () => void;
  /**
   * Anteil der Kartenhöhe, den das mobile Sheet unten belegt. Gesetzt heißt:
   * Route im oberen Drittel zentrieren statt frei einzupassen.
   */
  bottomInset?: number;
  /**
   * Breite, die links von der Suchspalte belegt ist (Desktop). Die Karte
   * zentriert Route und Fokuspunkt dann im REST, also rechts daneben.
   */
  leftInset?: number;
  /**
   * Höhe, die die eingeklappte Suchmaske oben belegt (mobil). Die Route wird
   * darunter eingepasst, sonst verschwindet ihr oberer Teil hinter der Maske.
   */
  topInset?: number;
  /**
   * Punkt, auf den die Karte schaut, wenn keine Verbindung gezeichnet wird
   * (Abfahrtsmodus: der Startpunkt). Format "lon,lat".
   */
  focusPoint?: string | null;
  /** Zoom für den Fokuspunkt (Standard 15). */
  /**
   * Ziel-Zoom fuer den Fokuspunkt. `null` = Stufe behalten und nur
   * verschieben (Standard fuer Kartenpunkt und eigener Standort).
   */
  focusZoom?: number | null;
  /**
   * Ab welchem Punkt der Fokus wieder zentrieren darf. Jeder Kartenklick setzt
   * einen neuen Punkt; ohne dieses Kennzeichen gilt der alte Standort-Fokus
   * weiter und holt die Karte beim naechsten Haltestellen-Tipp wieder dorthin
   * (gemeldet 28.10.: Kartenpunkt gesetzt, dann Haltestelle angetippt ->
   * Karte sprang zum zuletzt eingegebenen Kartenpunkt).
   */
  focusToken?: string | null;
  /**
   * Beide Suchfelder gefuellt: dann laeuft eine Verbindungssuche und die
   * Kamera gehoert der Route. Der Fokuspunkt darf nicht mehr zentrieren —
   * auch nicht, wenn sein Timer schon laeuft.
   */
  sucheLaeuft?: boolean;
  /** Eigener Standort ("lon,lat"): pulsierender Punkt, immer sichtbar. */
  userLocation?: string | null;
  /**
   * Tipp auf den eigenen Standort: diesen als Start in die Suche uebernehmen.
   * Ohne Handler bleibt der Punkt nur Anzeige.
   */
  onUserLocationPick?: () => void;
  /**
   * Der Fokuspunkt wurde gesetzt. Der Aufrufer darf ihn danach vergessen —
   * sonst springt die Karte erneut dorthin, sobald sich andere Props aendern.
   */
  onFocusDone?: () => void;
  /** "detail", wenn die Detailansicht offen ist — dann wird neu eingepasst. */
  sheetState?: "list" | "detail";
  /**
   * Etappe, auf die die Karte zoomen soll (Index in `connection.legs`).
   * `null` = ganze Route. Wird beim Tipp auf eine Etappe in den
   * Verbindungsdetails gesetzt.
   */
  focusedLegIndex?: number | null;
  /**
   * Kompletter Fahrzeugverlauf einer Abfahrt (alle Halte + Fahrspur). Ist er
   * gesetzt, zeichnet die Karte die echte Fahrspur und passt sie ein.
   */
  tripRun?: TripRun | null;
  /** Haltestelle unserer Abfahrt — wird als offener Ring hervorgehoben. */
  tripStopId?: string | null;
  /**
   * Haltestelle, deren Steige gezeigt werden, auch ohne offenes Popover —
   * im Abfahrtsmodus („Abfahrten dieser Haltestelle suchen"). Ein angetippter
   * Marker hat Vorrang.
   */
  platformStop?: MapStop | null;
  /**
   * Sprache der Kartenbeschriftung. Wird von `MapSurface` durchgereicht; hier
   * wird sie nur uebernommen, damit die Prop-Typen beider Engines gleich
   * bleiben (MapLibre braucht sie zum Laden der Haltestellennamen).
   */
  lang?: "de" | "it" | "en";
  className?: string;
}

/**
 * Sichtbarer Kartenstreifen in Container-Koordinaten: Unterkante der Suchmaske
 * bis Oberkante des Sheets. Gemessen statt aus den Props gerechnet, denn
 * `--chrome-top` (Suchmaske) und der Sheet-Inset sind vom Fenster aus gemessen,
 * der Kartencontainer beginnt aber erst unter der Topbar. Die Differenz schob
 * jeden Fokus um die halbe Topbar nach unten, und ein Inset, der waehrend der
 * Sheet-Animation gemessen wurde, um weitere ~25 px.
 */


/**
 * Karte mit Haltestellen-Ebene: laden nach Ausschnitt, ab Zoom 15 beschriften,
 * aktive Haltestellen voll, alle anderen ausgegraut, Hover hebt hervor.
 */
export function MapView({
  activeStops,
  activeIds = [],
  onMapClick,
  onStopClick,
  bottomInset,
  topInset = 0,
  leftInset = 0,
  platformStop = null,
  onFocusDone,
  focusPoint = null,
  /*
    14 statt 15: bei 15 fuellte der fokussierte Punkt fast den Bildschirm,
    die Umgebung fehlte. 14 zeigt den Ort mit den Nachbarstraßen — naeher
    herangehen kann man per Geste.
  */
  focusZoom = null,
  focusToken = null,
  sucheLaeuft = false,
  userLocation = null,
  onUserLocationPick,
  connection = null,
  focusedLegIndex = null,
  tripRun = null,
  tripStopId = null,
  layer = "standard",
  onSetStop,
  className,
}: MapViewProps) {
  const t = useT();
  const locale = useLocale();
  const containerRef = useRef<HTMLDivElement>(null);
  const onMapClickRef = useRef(onMapClick);
  onMapClickRef.current = onMapClick;
  const mapRef = useRef<LeafletMap | null>(null);
  const LRef = useRef<typeof import("leaflet") | null>(null);
  const tileRef = useRef<LayerRef | null>(null);
  const clusterRef = useRef<MarkerClusterGroup | null>(null);
  const routeRef = useRef<LayerGroup | null>(null);
  /** Fahrspur der offenen Abfahrt (eigene Ebene, eigener Einpass-Lauf). */
  const tripRouteRef = useRef<LayerGroup | null>(null);
  /**
   * Halte INNERHALB der gezeigten Verbindung — eigene Ebene, damit sie sich
   * mit der Zoomstufe ein- und ausblenden laesst.
   */
  const zwischenhalteRef = useRef<LayerGroup | null>(null);
  /** Start/Ziel-Ringe: eigene Ebene, unabhaengig vom entprellten Zeichnen. */
  const activeRef = useRef<LayerGroup | null>(null);
  const platformRef = useRef<LayerGroup | null>(null);
  const timerRef = useRef<number | undefined>(undefined);
  const runRef = useRef(0);
  const markerIndex = useRef(new Map<string, { marker: Marker; stop: MapStop }>());
  /**
   * Popup-Knoten je Haltestelle, noch ohne Inhalt. Er wird beim Oeffnen
   * gefuellt; gebraucht wird er vorher, um die Hoehe zu kennen. Beim ERSTEN
   * Tipp gibt es naemlich noch kein offenes Popup, dessen Masse man messen
   * koennte — Leaflet zeigt den Inhalt erst nach dem Oeffnen (und dann ohne
   * Hoehe).
   */
  const popupEls = useRef(new Map<string, HTMLDivElement>());

  /** Per Tipp geöffnetes Popup bleibt stehen (kein Hover-Close). */
  const popoverPinnedRef = useRef(false);
  /** Haltestelle, deren Popup gerade festgepinnt ist (überlebt Redraws). */
  const pinnedStopIdRef = useRef<string | null>(null);
  /** Zählt eigene Kartenbewegungen (Zentrieren), die die Sperre nicht lösen. */
  const programmaticMoveRef = useRef(0);
  /**
   * Bis zu diesem Zeitpunkt loest keine Bewegung die Popover-Sperre: direkt
   * nach dem Antippen bewegt die Karte sich selbst (Zentrieren, Nachziehen des
   * Popovers, Sheet klappt weg). Nicht jede dieser Bewegungen laeuft ueber den
   * programmatischen Zaehler — ueber dieses Fenster ist das egal.
   */
  const pinGraceUntilRef = useRef(0);
  /** Marker wurde gerade angetippt — Karten-Handler soll dann nicht reagieren. */
  const markerClickRef = useRef(false);
  /** Aktueller Stop-Auswahl-Callback (Popup-Handler bleiben sonst veraltet). */
  const onSetStopRef = useRef(onSetStop);
  onSetStopRef.current = onSetStop;
  /** Haltestelle angetippt — dieselbe Wirkung wie ein Klick auf die Karte. */
  const onStopClickRef = useRef(onStopClick);
  onStopClickRef.current = onStopClick;
  const onFocusDoneRef = useRef(onFocusDone);
  onFocusDoneRef.current = onFocusDone;
  const onUserLocationPickRef = useRef(onUserLocationPick);
  onUserLocationPickRef.current = onUserLocationPick;

  // Insets auch in den Leaflet-Handlern aktuell halten (sie werden einmalig
  // gebunden und sehen keine neuen Props).
  const bottomInsetRef = useRef<number>(bottomInset ?? 0);
  bottomInsetRef.current = bottomInset ?? 0;
  const topInsetRef = useRef<number>(topInset ?? 0);
  topInsetRef.current = topInset ?? 0;
  /*
    Ränder als Ref: der Einpass-Effekt hängt bewusst NICHT an `leftInset`
    (sonst flog die Karte beim Aufgehen des Details ein zweites Mal). Gelesen
    wird deshalb der aktuelle Wert zur Laufzeit des Timers, nicht der aus dem
    Render, der den Effekt gestartet hat.
  */
  const leftInsetRef = useRef<number>(leftInset ?? 0);
  leftInsetRef.current = leftInset ?? 0;
  /* Aktuelle Verbindung/Spur zur Laufzeit des Fokus-Timers (siehe unten). */
  const connectionRef = useRef<Connection | null>(connection);
  connectionRef.current = connection;
  const tripRunRef = useRef<TripRun | null>(tripRun);
  tripRunRef.current = tripRun;
  /*
    Laeuft eine Verbindungssuche? Dann gehoert die Kamera der Route, nicht der
    Haltestelle im Startfeld. Als Prop von aussen gesetzt (beide Felder
    gefuellt) — der Fokus-Timer liest den Wert zur Laufzeit.
  */
  /** Kennzeichen des Fokus-Laufs, der zentrieren darf (siehe Fokus-Effekt). */
  const focusTokenRef = useRef<string | null>(null);
  const sucheLaeuftRef = useRef(sucheLaeuft);
  sucheLaeuftRef.current = sucheLaeuft;
  const bottomInsetLiveRef = useRef<number | undefined>(bottomInset);
  bottomInsetLiveRef.current = bottomInset;
  const [belowZoom, setBelowZoom] = useState(true);
  /** Aktuelle Zoomstufe — steuert, ob die Steig-Ebene sichtbar ist. */
  const [zoom, setZoom] = useState(14);
  /** Karte steht (Panes angelegt) — Effekte dürfen Marker setzen. */
  const [ready, setReady] = useState(false);
  /*
    Bewegungsprotokoll — nur mit `?mapdebug=1`. Es zeichnet auf, wie oft und
    mit wie vielen Zoomstufen die Karte fahrt; ohne Messung laesst sich
    „zu viel Bewegung" nicht beurteilen.
  */
  const mapDebug =
    typeof window !== "undefined" && new URLSearchParams(window.location.search).has("mapdebug");
  useMoveLog(ready ? mapRef.current : null, mapDebug);
  const [count, setCount] = useState(0);
  /**
   * Haltestelle des offenen Popovers. Das Popover ist der einzige Ort, an dem
   * eine Haltestelle „ausgewählt" ist — deshalb hängen die Steige daran.
   */
  const [popupStop, setPopupStop] = useState<MapStop | null>(null);
  /*
    Steig-Ziel: das offene Popover hat Vorrang, sonst die Haltestelle des
    Abfahrtsmodus. Über die ID verglichen, weil `platformStop` bei jedem
    Render ein neues Objekt ist (aus `toMapStop`) und der Zeichen-Effekt sonst
    bei jedem Render neu liefe.
  */
  const platformTarget = popupStop ?? platformStop;
  const platformTargetRef = useRef<MapStop | null>(null);
  platformTargetRef.current = platformTarget;
  const platformTargetId = platformTarget?.id ?? null;
  const { data: platforms } = usePlatforms(platformTargetId);

  // Aktuelle Werte für den asynchronen Ladepfad.
  const stateRef = useRef({ stops: [] as MapStop[], activeIds, activeStops, connection, hovered: null as string | null });
  stateRef.current = { stops: stateRef.current.stops, activeIds, activeStops, connection, hovered: stateRef.current.hovered };

  /**
   * Hoehe des Popovers, die zum ersten Tipp passt.
   *
   * Vorher: `popupEl.offsetHeight` — beim ersten Tipp 0 (das Popup oeffnete
   * erst danach). Die Rechnung fiel damit auf „Mitte des Streifens" zurueck,
   * der Kopf stand hinter der Suchmaske, und korrekt wurde es erst beim
   * zweiten Tipp, wenn das Popup schon offen war.
   *
   * Jetzt: aus dem festen Popup-Knoten der Haltestelle eine Attrappe bauen
   * (gleiche Breite, gleiche Klassen) und deren Hoehe messen. Sie liegt
   * unsichtbar im Kartencontainer — nicht im Dokumentfluss, also ohne
   * Layoutsprung.
   */
  const measurePopup = (stopId: string, maxWidth: number): number => {
    const el = popupEls.current.get(stopId);
    const container = containerRef.current;
    if (!el || !container) return 0;
    const probe = el.cloneNode(true) as HTMLElement;
    probe.style.position = "absolute";
    probe.style.visibility = "hidden";
    probe.style.pointerEvents = "none";
    /*
      Gleiche Huelle und Breite wie das echte Popup: Leaflet setzt
      `leaflet-popup-content-wrapper` (weiss, Radius, Schatten) und
      `maxWidth` als `content`-Breite; `min-width: 240px` steht in globals.css.
    */
    probe.className = "leaflet-popup stop-popup";
    probe.innerHTML = `<div class="leaflet-popup-content-wrapper"><div class="leaflet-popup-content" style="width:${maxWidth}px">${el.innerHTML}</div></div>`;
    container.appendChild(probe);
    const height = probe.offsetHeight;
    probe.remove();
    return height;
  };

  /**
   * Gemeinsamer Header: Name + Ort.
   */
  const stopHeaderNode = (stop: MapStop): HTMLElement => {
    const wrap = document.createElement("div");
    wrap.className = "stop-popup__header";

    const title = document.createElement("p");
    title.className = "stop-popup__title";
    title.textContent = stop.name;
    wrap.appendChild(title);

    if (stop.place) {
      const place = document.createElement("p");
      place.className = "stop-popup__place";
      place.textContent = stop.place;
      wrap.appendChild(place);
    }
    return wrap;
  };

  /**
   * Route-Knoten (Umstiege, Start, Ziel): nur Header, keine Abfahrten.
   */
  const routePopupNode = (stop: MapStop): HTMLElement => stopHeaderNode(stop);

  /**
   * Baut alle Haltestellen-Marker einmal neu. Läuft beim Laden eines
   * Ausschnitts und wenn sich die aktive Auswahl ändert — nicht bei Hover.
   */
  const draw = () => {
    const L = LRef.current;
    const map = mapRef.current;
    const cluster = clusterRef.current;
    if (!L || !map || !cluster) return;

    const { stops } = stateRef.current;

    /*
      Inkrementell zeichnen: bestehende Marker bleiben im Cluster, es kommen
      nur neue dazu, verschwundene fliegen raus.
      Vorher wurde bei jedem `refresh()` (nach jedem Verschieben) alles
      gelöscht und neu gebaut. Das riss ein offenes Popup mit, und am Rand des
      Ausschnitts ändert sich beim Schieben praktisch immer die Trefferliste —
      der Vergleich ganzer ID-Listen half deshalb nicht.
    */
    const wanted = new Set(stops.map((stop) => stop.id));

    // Raus, was nicht mehr im Ausschnitt liegt. Über eine Kopie iterieren:
    // Löschen während der Iteration leert sonst die Map, und danach gilt
    // jeder Marker als „neu“ (kompletter Neuaufbau bei jedem Pan).
    for (const [id, entry] of [...markerIndex.current]) {
      if (wanted.has(id)) continue;
      cluster.removeLayer(entry.marker);
      markerIndex.current.delete(id);
    }

    // Rein, was neu ist. Reihenfolge der stops = Reihenfolge der Marker.
    const markers: Marker[] = [];

    const makeMarker = (stop: MapStop): { marker: Marker; popupEl: HTMLDivElement } => {
      const marker: Marker = L.marker([stop.lat, stop.lon], {
        icon: dotIcon(L, false, stop.mot),
        title: stop.name,
        alt: stop.name,
        keyboard: true,
        riseOnHover: true,
      });

      /*
        Popover mit Leaflet-Hausmitteln: Leaflet platziert, hält im Kartenrand
        und räumt selbst auf. Vorher lag hier ein React-Overlay, das gegen die
        z-Indizes der Leaflet-Panes kämpfte (Marker 600) und nur mit z-500
        sichtbar blieb.
        Ein Popup gehört zur Haltestelle: geöffnet wird es per Tipp (und per
        Tastaturfokus), nicht beim bloßen Überfahren.
      */
      /*
        Popup einmal binden: ein fester Content-Knoten, in den beim Öffnen
        genau EIN React-Baum gemountet wird. Vorher standen hier zwei
        click-Handler plus `popupopen`, die alle denselben Ladepfad auslösten —
        die Abfahrten hingen sich dadurch mehrfach ins Popover.
      */
      const popupEl = document.createElement("div");
      marker.bindPopup(popupEl, {
        closeButton: false,
        offset: [0, -10],
        className: "stop-popup",
        autoPan: false,
        maxWidth: POPUP_MAX_WIDTH,
      });

      let popupRoot: Root | null = null;
      marker.on("popupopen", () => {
        /*
          Rolle und Name: das Popover liegt in der Karte (`role="application"`),
          ohne beides findet ein Screenreader den Inhalt nicht. Der Fokus
          wandert hinein, damit die Tastatur direkt bei Start/Ziel landet;
          Escape schließt (Leaflet-Standard).
        */
        popupEl.setAttribute("role", "dialog");
        popupEl.setAttribute("aria-label", t("map.stopAria", { name: stop.name }));
        // Steige dieser Haltestelle zeigen (eine Anfrage, die API cached 1 h).
        setPopupStop(stop);
        popupEl.tabIndex = -1;
        // Defensiv: ein zweiter Root auf demselben Element würde den Inhalt
        // doppeln — genau der Fehler, den dieser Umbau behoben hat.
        popupRoot?.unmount();
        popupRoot = createRoot(popupEl);
        popupRoot.render(
          <StopPopupCard
            stop={stop}
            label={t}
            locale={locale}
            onPick={(kind) => {
              popoverPinnedRef.current = false;
              onSetStopRef.current?.(kind, stop);
              mapRef.current?.closePopup();
            }}
          />,
        );
        popupEl.focus();
      });
      marker.on("popupclose", () => {
        popupRoot?.unmount();
        popupRoot = null;
        setPopupStop((current) => (current?.id === stop.id ? null : current));
      });
      /*
        Kein Popup bei Hover mehr — auch am Desktop. Das Popover erscheint nur
        noch per Klick/Tipp: es verdeckt sonst beim bloßen Überfahren die Karte.
        Die Hervorhebung des Punkts bleibt (billig, hilt beim Zielen).
        Bei Tastaturfokus öffnet es weiterhin: ohne das käme man per Tab nicht
        an die Aktionen.
      */
      marker.on("mouseover", () => {
        setHover(stop, marker);
      });
      marker.on("focus", () => {
        setHover(stop, marker);
        if (!marker.isPopupOpen()) marker.openPopup();
      });
      /*
        Kein Schließen bei mouseout/blur mehr. Ein Popup gehört hier zur
        Haltestelle, nicht zum Zeiger — und auf dem Touchscreen feuert
        `mouseout` direkt nach dem Tipp, weil der „Finger“ verschwindet.
        Geschlossen wird nur durch: anderen Marker wählen, Karte bewegem,
        oder eine Aktion im Popup.
      */
      marker.on("mouseout", () => {
        if (popoverPinnedRef.current) return;
        clearHover(marker, stop.mot);
      });
      marker.on("blur", () => {
        if (popoverPinnedRef.current) return;
        clearHover(marker, stop.mot);
      });
      marker.on("click", () => {
        markerClickRef.current = true;
        window.setTimeout(() => {
          markerClickRef.current = false;
        }, 0);
        popoverPinnedRef.current = true;
        pinGraceUntilRef.current = Date.now() + 1500;
        pinnedStopIdRef.current = stop.id;
        setHover(stop, marker);
        onStopClickRef.current?.();

        /*
          Popup nach der Bewegung öffnen. Das späte Öffnen ist nur noch
          Kosmetik: `draw()` zeichnet inkrementell (vorhandene Marker bleiben),
          deshalb überlebt ein offenes Popup das Verschieben der Karte.
        */
        const openWhenSettled = () => {
          window.requestAnimationFrame(() => {
            if (!popoverPinnedRef.current) return;
            if (!marker.isPopupOpen()) marker.openPopup();
            /*
              Jetzt ist die Popover-Höhe bekannt: es wächst vom Marker nach OBEN.
              Ohne diesen zweiten Blick landete sein Kopf unter der Suchmaske
              („Popover wird verdeckt"). Beides gemessen, nicht geschätzt —
              deshalb stimmt es auch bei 2 oder 3 Abfahrten.
            */
            const popupEl = marker.getPopup()?.getElement() ?? popupEls.current.get(stop.id) ?? null;
            const liveMap = mapRef.current;
            if (!popupEl || !liveMap || bottomInsetRef.current == null) return;
            const live = visibleStrip(liveMap);
            const markerY = liveMap.latLngToContainerPoint(marker.getLatLng()).y;
            /* Regel in `popupPosition.ts` (getestet): Kopf unter die Maske
               bringen, Marker nicht ans Sheet kleben. Die Hoehe kommt aus der
               Attrappe — beim ersten Tipp ist das echte Popup noch nicht
               gemessen (`offsetHeight` waere 0). */
            const popupHeight = popupEl.offsetHeight || measurePopup(stop.id, POPUP_MAX_WIDTH);
            const wanted = popupCenterTarget(live, popupHeight);
            const dy = Math.round(markerY - wanted);
            if (Math.abs(dy) > 2) {
              programmaticMoveRef.current += 1;
              markMove("popup-pan");
              liveMap.panBy([0, dy], { animate: true, duration: 0.3 });
            }
          });
        };

        const map = mapRef.current;
        const size = map?.getSize();
        if (!map || !size) {
          openWhenSettled();
          return;
        }

        /*
          Kein Zoom beim Antippen: die Karte faehrt nur zur Haltestelle und
          behaelt die Stufe, die der Nutzer eingestellt hat. Heranzoomen stoert
          beim Suchen mehr, als es hilft.
        */

        /*
          Haltestelle in den sichtbaren Bereich holen — und den Popover-Kopf
          darin unterbringen. `visibleStrip` misst Suchmaske und Sheet direkt
          am DOM (Topbar- und Animationsversatz fallen damit weg).
        */
        const strip = bottomInsetRef.current != null ? visibleStrip(map) : { top: 12, bottom: size.y };
        /*
          Ziel inklusive Popover-Hoehe: das Popover waechst vom Marker nach
          oben. Ohne das stand der Kopf beim ERSTEN Tipp hinter der Suchmaske —
          die Korrektur sah man erst beim zweiten (Meldung 28.10.).
        */
        const targetY = stopTargetY(strip, measurePopup(stop.id, POPUP_MAX_WIDTH));
        const point = map.latLngToContainerPoint(marker.getLatLng());
        const delta = panDelta(point, boxOf(map), targetY);
        const { dx, dy } = delta;

        // Schon mittig: keine Bewegung, also auch kein Warten.
        if (isNegligible(delta)) {
          openWhenSettled();
          return;
        }

        programmaticMoveRef.current += 1;
        map.once("moveend", () => {
          programmaticMoveRef.current = Math.max(0, programmaticMoveRef.current - 1);
          openWhenSettled();
        });
        // Weiche Fahrt statt Sprung — dieselbe Dauer wie die automatischen Bewegungen.
        markMove("popup-pan");
        map.panBy([dx, dy], { animate: true, ...FLY });
      });

      /*
        Den Popup-Knoten mitgeben: beim ersten Tipp existiert kein offenes
        Popup, dessen Hoehe man messen koennte — Leaflet zeigt den Inhalt erst
        nach dem Oeffnen (und dann ohne Masse). Ohne diese Hoehe landete der
        Kopf hinter der Suchmaske, und die Korrektur kam erst beim zweiten Tipp.
      */
      return { marker, popupEl };
    };

    // Nur fehlende Marker erzeugen; vorhandene bleiben samt Popup stehen.
    const neu: Array<{ id: string; popupEl: HTMLDivElement }> = [];
    for (const stop of stops) {
      if (markerIndex.current.has(stop.id)) continue;
      const created = makeMarker(stop);
      markers.push(created.marker);
      neu.push({ id: stop.id, popupEl: created.popupEl });
    }
    for (const entry of neu) popupEls.current.set(entry.id, entry.popupEl);

    cluster.addLayers(markers);

    /*
      markercluster.js erzeugt beim Hinzufügen die DOM-Knoten der Gruppe neu —
      auch für unveränderte Marker. Ein offenes Popup überlebt das nicht,
      deshalb nach dem Zeichnen den gepinnten Stop wieder aufmachen.
    */
    if (popoverPinnedRef.current && pinnedStopIdRef.current) {
      const entry = markerIndex.current.get(pinnedStopIdRef.current);
      if (entry) {
        window.requestAnimationFrame(() => {
          if (popoverPinnedRef.current && !entry.marker.isPopupOpen()) {
            entry.marker.openPopup();
          }
        });
      }
    }
    setCount(stops.length);
  };

  /** Nur das eine Marker-Icon ersetzen — Hover kostet keinen Neuaufbau. */
  const setHover = (stop: MapStop, marker: Marker) => {
    if (stateRef.current.hovered === stop.id) return;
    stateRef.current.hovered = stop.id;
    marker.setIcon(dotIcon(LRef.current!, true, stop.mot));
  };

  const clearHover = (marker: Marker, mot?: string) => {
    stateRef.current.hovered = null;
    marker.setIcon(dotIcon(LRef.current!, false, mot));
  };

  /*
    Steige zeichnen: punktierte Linie von der Haltestelle zu jedem Steig, dort
    die Kugel mit dem Kürzel. Läuft nur für die gewählte Haltestelle — an einem
    Bahnhof mit 17 Steigen wäre die Ebene sonst dauerhaft unruhig.
  */
  useEffect(() => {
    const L = LRef.current;
    const group = platformRef.current;
    if (!L || !group) return;
    const target = platformTargetRef.current;
    // Weit draußen aus: sonst blieben die Kugeln bei jeder Stufe sichtbar.
    if (!target || !platforms?.length || zoom < PLATFORM_MIN_ZOOM) {
      group.clearLayers();
      return;
    }
    drawPlatforms(L, group, target, platforms, t);
    // `t` uebersetzt die Steig-Beschriftung; ohne ihn bliebe sie nach einem
    // Sprachwechsel stehen.
  }, [ready, platformTargetId, platforms, zoom, t]);

  /*
    Start/Ziel/Zwischenziel als eigene Ringe — SOFORT, nicht erst mit dem
    entprellten Laden der Haltestellen. Vorher hing das an `draw()`, deshalb
    erschien der Knoten beim Hinzoomen spürbar später als die Steige.
    Der Schlüssel hält den Effekt ruhig: `activeStops` ist bei jedem Render ein
    neues Array, der Inhalt ändert sich aber selten. Deshalb steht `activeKey`
    in den Abhängigkeiten und `activeStops` selbst nicht — dieselben Daten,
    stabile Identität.
  */
  const activeKey = activeStops.map((stop) => `${stop.id}:${stop.lat}:${stop.lon}`).join("|");
  useEffect(() => {
    const L = LRef.current;
    const group = activeRef.current;
    if (!L || !group || !ready) return;
    group.clearLayers();
    for (const stop of activeStops) {
      L.marker([stop.lat, stop.lon], {
        pane: ACTIVE_PANE,
        icon: L.divIcon({
          className: "stop-dot stop-dot--active",
          html: `<span style="background:${token("--surface")};border:3px solid ${token("--brand")}"></span>`,
          iconSize: [14, 14],
          iconAnchor: [7, 7],
        }),
        title: stop.name,
        alt: stop.name,
        keyboard: true,
      })
        .bindTooltip(stop.name, { direction: "top", offset: [0, -10], className: "stop-label" })
        .addTo(group);
    }
    /*
      `locale` steht bewusst in den Abhaengigkeiten: der Popup-Inhalt wird mit
      `createRoot` ausserhalb des Sprach-Baums gerendert und merkt einen
      Sprachwechsel nicht von selbst. Ohne `locale` bliebe er in der alten
      Sprache stehen. `t` haengt ebenfalls daran.
    */
    // eslint-disable-next-line react-hooks/exhaustive-deps -- activeStops steckt in activeKey
  }, [activeKey, ready, locale, t]);

  /**
   * Lädt die Haltestellen für den Ausschnitt — genau ein Lauf zur Zeit.
   * Ein neuer Aufruf verwirft die alte Anfrage; nur die Antwort des letzten
   * Laufs wird gezeichnet, damit sich konkurrierende Timer nicht aufheben.
   */
  const refresh = () => {
    const map = mapRef.current;
    if (!map) return;

    window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(async () => {
      const run = ++runRef.current;
      const z = map.getZoom();
      setBelowZoom(z < STOPS_ZOOM);

      if (z < STOPS_ZOOM) {
        stateRef.current.stops = [];
        clusterRef.current?.clearLayers();
        setCount(0);
        return;
      }

      const b = map.getBounds();
      const bounds: Bounds = {
        minLat: b.getSouth(),
        minLon: b.getWest(),
        maxLat: b.getNorth(),
        maxLon: b.getEast(),
      };

      let next: MapStop[] = [];
      try {
        next = await loadStopsInBounds(bounds, z, locale);
      } catch {
        next = [];
      }
      if (run !== runRef.current) return; // ein neuerer Lauf hat übernommen

      stateRef.current.stops = next;
      draw();
    }, PAN_DEBOUNCE_MS);
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const L = (await import("leaflet")).default;
      await import("leaflet/dist/leaflet.css");
      if (cancelled || !containerRef.current || mapRef.current) return;
      LRef.current = L;
      const map = L.map(containerRef.current, { zoomControl: false, center: [46.4983, 11.3548], zoom: 14, maxZoom: 19 });
      // Kacheln enden bei 16; darüber wird hochskaliert statt grau zu bleiben.
      tileRef.current = L.tileLayer(LAYERS.standard.url, {
        attribution: LAYERS.standard.attribution,
        maxZoom: 19,
        maxNativeZoom: 16,
      }).addTo(map);
      // Keine Zoom-Knöpfe: mobil wäre die Fläche belegt, und Zoom läuft über
      // Pinch/Drag bzw. am Desktop über Mausrad und Doppelklick.
      // MarkerCluster: übernimmt Pane-Verwaltung und inkrementelles Hinzufügen.
      await import("leaflet.markercluster");
      /*
        Linienverläufe liegen ÜBER den Haltestellen und Clustern (630), aber
        UNTER dem Popover (700): der Verlauf ist die Hauptinformation, ein
        grauer Punkt darf ihn nicht zudecken. Rand, Farbe und Halte bekommen
        getrennte Ebenen — sonst entscheidet die DOM-Reihenfolge, ob der Rand
        einer Linie die Farbe der nächsten überdeckt.
      */
      for (const [name, z] of [
        [LINE_PANE_OUTLINE, LINE_Z_OUTLINE],
        [LINE_PANE, LINE_Z],
        [LINE_PANE_STOPS, LINE_Z_STOPS],
      ] as const) {
        map.createPane(name);
        const el = map.getPane(name);
        if (el) el.style.zIndex = String(z);
      }
      // Eigener Pane über Markern und Route: der eigene Standort bleibt auch
      // sichtbar, wenn die Haltestellen bei aktiver Route gedämpft werden.
      map.createPane("user");
      const userPane = map.getPane("user");
      if (userPane) userPane.style.zIndex = "650";
      /*
        Steige: über den Haltestellenpunkten (600), unter dem eigenen Standort
        (650) und unter dem Popover (700). Das Popover bleibt damit lesbar.
      */
      map.createPane(PLATFORM_PANE);
      const platformPane = map.getPane(PLATFORM_PANE);
      if (platformPane) platformPane.style.zIndex = String(PLATFORM_PANE_Z);
      /*
        Haltestellenpunkte (Leaflet-Standard 600) ueber die Steige heben: der
        Punkt am Bahnhof wurde sonst von den Steig-Kugeln verdeckt.
      */
      const markerPaneEl = map.getPane("markerPane");
      if (markerPaneEl) markerPaneEl.style.zIndex = "630";
      /*
        Eigene Ebene fuer Start/Ziel: sie darf nicht am entprellten Neuzeichnen
        haengen (dann erschien der Knoten erst nach dem Laden der Haltestellen)
        und muss ueber den Steigen liegen.
      */
      map.createPane(ACTIVE_PANE);
      const activePaneEl = map.getPane(ACTIVE_PANE);
      if (activePaneEl) activePaneEl.style.zIndex = String(ACTIVE_PANE_Z);
      activeRef.current = L.layerGroup([], { pane: ACTIVE_PANE }).addTo(map);
      routeRef.current = L.layerGroup([], { pane: LINE_PANE }).addTo(map);
      // Eigene Ebene fuer die Fahrspur einer Abfahrt: sie und die Route einer
      // Verbindung schliessen sich aus, teilen sich aber dieselbe Zeichenflaeche.
      tripRouteRef.current = L.layerGroup([], { pane: LINE_PANE }).addTo(map);
      zwischenhalteRef.current = L.layerGroup([], { pane: LINE_PANE_STOPS }).addTo(map);
      platformRef.current = L.layerGroup([], { pane: PLATFORM_PANE }).addTo(map);

      /*
        Clustering ruhiger und lesbarer:
        - kleinerer Radius (34 statt 48): ein paar Pixel Verschieben lässt
          Gruppen nicht mehr auf- und zuspringen
        - Einzelmarker schon ab Zoom 17 (vorher 16)
        - kein Spiderfy: ein Tipp auf einen Cluster zoomt sanft eine Stufe
          hinein, statt Strahlen über die Karte zu ziehen
        - keine Zähl-Ziffer: Ringe nach Dichte (siehe globals.css)
      */
      const clusters = L.markerClusterGroup({
        /*
          Die Cluster-Bewegungen sind Leaflets eigene (JS/CSS). Bei „reduce"
          aus — sonst zoomen sie weiter animiert auf, obwohl der Rest ruhig ist.
        */
        animate: !reducedMotion(),
        animateAddingMarkers: !reducedMotion(),
        showCoverageOnHover: false,
        spiderfyOnMaxZoom: false,
        zoomToBoundsOnClick: true,
        chunkedLoading: true,
        maxClusterRadius: 34,
        disableClusteringAtZoom: 17,
        clusterPane: "markerPane",
        iconCreateFunction: (clusterGroup) => {
          const count = clusterGroup.getChildCount();
          // Zaehltext kommt aus dem Katalog (der Cluster-Text ist fuer Screenreader).
          const stopCount = t("map.stopCount", { count });
          const size = count < 5 ? 26 : count < 20 ? 32 : count < 60 ? 38 : 44;
          return L.divIcon({
            className: `stop-cluster stop-cluster--${size}`,
            /*
              Der Cluster ist ein Knopf (`role="button"` setzt Leaflet) und
              braucht deshalb einen zugänglichen Namen — der farbige Punkt
              allein ist dekorativ. Die Zahl steht für den Screenreader im Text.
            */
            html: `<span class="stop-cluster__dot" aria-hidden="true"></span><span class="sr-only">${stopCount}</span>`,
            iconSize: [size, size],
            iconAnchor: [size / 2, size / 2],
          });
        },
      });
      /*
        Tipp auf einen Cluster: eine Stufe hinein statt voller Bounds-Sprung.
        Leaflet typed das Event generisch, die Cluster-Erweiterung liefert
        `latlng` mit — deshalb hier einmal eng gefasst.
      */
      clusters.on("clusterclick", ((event: unknown) => {
        const e = event as { latlng?: { lat: number; lng: number } };
        const map = mapRef.current;
        if (!map || !e.latlng) return;
        // Jedes Element auf der Karte klappt die Suchmaske ein — auch ein Cluster.
        onStopClickRef.current?.();
        const zoom = Math.min(map.getZoom() + 2, map.getMaxZoom());
        map.flyTo([e.latlng.lat, e.latlng.lng], zoom, { duration: 0.4 });
      }) as never);
      clusterRef.current = clusters;
      clusters.addTo(map);
      mapRef.current = map;
      setReady(true);
      // Tipp auf die freie Karte. Callback über Ref lesen, damit die einmal
      // registrierte Handler-Funktion nicht am alten Closure hängt.
      map.on("click", (event: L.LeafletMouseEvent) => {
        if (markerClickRef.current) return;
        /*
          Klicks IM Popover (Start/Ziel) sind keine Kartenklicks. Sie blubbern
          bis hierher durch und setzten sonst einen Kartenpunkt, der die eben
          gewaehlte Haltestelle sofort wieder ueberschrieb. Dasselbe gilt fuer
          die Bedienelemente der Karte (Zoom, Ebenen).
        */
        /*
          `composedPath()` statt `closest()`: der Pfad steht beim Auslösen fest.
          Das Popover schliesst sich im SELBEN Klick (Start/Ziel ruft
          closePopup), danach ist der Knopf aus dem Baum geloest und `closest`
          findet nichts mehr — der Klick galt dann faelschlich der Karte.
        */
        const pfad =
          (event.originalEvent as Event | undefined)?.composedPath?.() ?? [];
        const ausPopover = pfad.some((knoten) => {
          const cls = (knoten as Element)?.classList;
          return Boolean(cls?.contains?.("leaflet-popup") || cls?.contains?.("leaflet-control"));
        });
        if (ausPopover) return;
        /*
          Tipp auf die freie Karte schliesst das Haltestellen-Popover.
          Leaflet tut das selbst ueber sein `preclick` — das funktioniert aber
          nur, solange ein Klick den Karten-Handler erreicht. Hier steht der
          zweite Weg, unabhaengig von Leaflets Ereignis-Reihenfolge: das
          Popover haengt an einer Haltestelle, ein Tipp daneben meint sie nicht
          mehr. Ohne diese Zeile blieb es auf dem Touchscreen stehen, bis ein
          zweiter Tipp kam.
        */
        popoverPinnedRef.current = false;
        pinnedStopIdRef.current = null;
        mapRef.current?.closePopup();
        /*
          Nur melden, keinen eigenen Marker setzen: der Punkt wird zum Start
          und erscheint damit als aktive Haltestelle (Ring). Ein zusätzlicher
          Klick-Pin war doppelt und sah dem eigenen Standort zu ähnlich.
        */
        onMapClickRef.current?.({ lat: event.latlng.lat, lon: event.latlng.lng });
      });
      // Popover gehört zur Position auf der Karte: beim Verschieben/Zoomen
      // schließen — aber nicht, wenn die Haltestelle gerade selbst das
      // Verschieben ausgelöst hat (Zentrieren per Tipp), sonst verschwindet
      // das Popover im selben Moment, in dem es erscheint.
      /*
        Karte vom NUTZER bewegt: festgepinntes Popup lösen. Das eigene
        Zentrieren nach einem Haltestellen-Tipp darf die Sperre nicht
        aufheben — sonst schließt der Mouse-Out das Popup sofort wieder
        (genau das war der „erscheint kurz und verschwindet“-Effekt).
        Leaflet unterscheidet das nicht, deshalb der Zähler.
      */
      map.on("movestart", () => {
        if (programmaticMoveRef.current > 0) return;
        if (Date.now() < pinGraceUntilRef.current) return;
        popoverPinnedRef.current = false;
      });
      map.on("zoomstart", () => {
        if (programmaticMoveRef.current > 0) return;
        if (Date.now() < pinGraceUntilRef.current) return;
        popoverPinnedRef.current = false;
      });
      /*
        Ein Klick auf die Karte schliesst das Popover ueber Leaflet selbst
        (`closeOnClick`). Die Sperre hier ebenfalls zu loesen war falsch: jeder
        Marker-Tipp erzeugt ZUSAETZLICH ein Karten-Klick-Ereignis, damit war das
        Popover direkt nach dem Oeffnen nicht mehr gepinnt und verschwand beim
        naechsten Zeichnen der Haltestellen.
      */
      /*
        Ein Ladevorgang pro Bewegung, nicht zwei: `zoomend` feuert bei einer
        Zoom-Geste ZUSÄTZLICH zum `moveend`. Beide riefen `refresh()` auf,
        dadurch wurden Haltestellen doppelt geholt und zweimal gezeichnet.
        `refresh()` entprellt zwar, aber die beiden Aufrufe lagen knapp
        auseinander und der zweite Lauf verwarf die Arbeit des ersten.
        Jetzt: nur `moveend` lädt; einen `zoomend`-Handler gibt es nicht mehr
        (er zog früher nur die Marker-Labels nach, die es nicht mehr gibt).
      */
      map.on("moveend", refresh);
      /*
        Nur die Stufe merken — die Steig-Ebene haengt daran. Bewusst KEIN
        refresh() hier: moveend laedt bereits, ein zweiter Lauf verwarf die
        Arbeit des ersten.
      */
      map.on("zoomend", () => setZoom(map.getZoom()));
      // Genau ein erster Lauf: Container hat erst nach dem ersten Frame Maße,
      // und draw() braucht den Cluster, der erst nach dem dynamischen Import steht.
      requestAnimationFrame(() => {
        map.invalidateSize();
        refresh();
      });
    })();
    return () => {
      cancelled = true;
      window.clearTimeout(timerRef.current);
      platformRef.current?.clearLayers();
      mapRef.current?.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const L = LRef.current;
    const map = mapRef.current;
    if (!L || !map) return;
    if (tileRef.current) map.removeLayer(tileRef.current);
    const next = L.tileLayer(LAYERS[layer].url, {
      attribution: LAYERS[layer].attribution,
      maxZoom: 19,
      maxNativeZoom: 16,
    }) as LayerRef;
    next.addTo(map);
    next.bringToBack?.();
    tileRef.current = next;
    /*
      `ready` gehoert in die Abhaengigkeiten: beim Laden ist die Theme-Wahl
      schon gesetzt, die Karte aber noch nicht fertig — der Wechsel lief dann
      ins Leere und wurde nie wiederholt (beim Neuladen im Dunkelmodus startete
      die Karte deshalb hell).
    */
  }, [layer, ready]);

  /*
    Halte der Verbindung nur bei naeherem Blick. Weit herausgezoomt liegen sie
    als Punktreihe auf der Linie und machen die Route unleserlich; der Verlauf
    selbst sagt dort schon alles.
  */
  useEffect(() => {
    const map = mapRef.current;
    const group = zwischenhalteRef.current;
    if (!map || !group) return;
    const pruefen = () => {
      const nah = map.getZoom() >= ZWISCHENHALTE_ZOOM;
      if (nah && !map.hasLayer(group)) group.addTo(map);
      if (!nah && map.hasLayer(group)) map.removeLayer(group);
    };
    pruefen();
    map.on("zoomend", pruefen);
    return () => {
      map.off("zoomend", pruefen);
    };
  }, [ready]);

  // Route zeichnen: Pfad je Etappe als Linie, Start/Umstieg/Ziel als Punkte.
  useEffect(() => {
    const L = LRef.current;
    const group = routeRef.current;
    if (!L || !group) return;
    group.clearLayers();
    if (!connection) return;

    const brand = token("--brand");
    const surface = token("--surface");

    const stops: Array<{ lat: number; lon: number; name: string; platform: string | null }> = [];
    /**
     * Halte INNERHALB einer Etappe. Sie gehoeren zur gezeigten Fahrt — auf der
     * Karte sollen sie sichtbar sein, waehrend alle fremden Haltestellen
     * gedaempft bleiben (die Daempfung liegt auf dem `marker`-Pane, diese
     * Punkte liegen im `route`-Pane).
     */
    const zwischenhalte: Array<{ lat: number; lon: number }> = [];

    for (const leg of connection.legs) {
      for (const stop of leg.intermediateStops ?? []) {
        const coords = parseCoords(stop.coords);
        if (coords) zwischenhalte.push(coords);
      }
      const path = parsePath(leg.path);
      if (path.length > 1) {
        // Jede Etappe in der Farbe ihres Verkehrsmittels — wie Badge und Detail.
        // Legs liefern mode.type statt motType.
        const legKind = motKindForLeg(leg);
        const legColor = motColorValue(legKind);
        /*
          Weiss umrandet: auf dunklen Karten verschwindet sonst die eine oder
          andere Linienfarbe im Untergrund.
          Fußweg gestrichelt: man sieht sofort, dass man das zu Fuß geht.
          Längere Striche (10/8) bleiben bei Zoom 14 noch erkennbar.
        */
        const { umrandung, linie } = linienStile({
          color: legColor,
          weight: 5,
          opacity: 0.85,
          ...(legKind === "walk" ? { dashArray: "1 9" } : {}),
        });
        L.polyline(path, umrandung).addTo(group);
        L.polyline(path, linie).addTo(group);
      }
      const from = parseCoords(leg.departure?.coords);
      const to = parseCoords(leg.arrival?.coords);
      const fromName = leg.departure?.name ?? "";
      const toName = leg.arrival?.name ?? "";
      if (from) stops.push({ ...from, name: fromName, platform: leg.departure?.platform ?? null });
      if (to) stops.push({ ...to, name: toName, platform: leg.arrival?.platform ?? null });
    }

    /*
      Knoten der Route: kein dauerhaft sichtbares Label mehr (das hing als
      Schild über der Karte und verdeckte die Route), dafür wieder ein Popover
      auf Tipp — Name, Ort, Gleis, aber ohne Start/Ziel-Aktionen, weil ein
      Umstieg der laufenden Verbindung keine neue Suche auslösen soll.
    */
    // Halte der Fahrt — dieselbe Optik wie im Fahrzeugverlauf. Eigene Ebene:
    // sie erscheint erst ab `ZWISCHENHALTE_ZOOM`.
    const zwischenhalteGruppe = zwischenhalteRef.current;
    zwischenhalteGruppe?.clearLayers();
    for (const halt of zwischenhalte) {
      L.circleMarker([halt.lat, halt.lon], {
        pane: LINE_PANE_STOPS,
        ...zwischenhaltStil(),
      }).addTo(zwischenhalteGruppe ?? group);
    }

    stops.forEach((stop, index) => {
      const isStart = index === 0;
      const isEnd = index === stops.length - 1;
      const marker = L.circleMarker([stop.lat, stop.lon], {
        pane: LINE_PANE_STOPS,
        radius: isEnd ? 8 : isStart ? 7 : 5,
        color: brand,
        // Wie im Detail: Start offen (heller Kern), Ziel gesetzt (gefüllt).
        fillColor: isEnd ? brand : surface,
        fillOpacity: 1,
        weight: isEnd ? 4 : 3,
      });

      const mapStop: MapStop = {
        id: `route-${index}`,
        name: stop.name,
        place: "",
        lat: stop.lat,
        lon: stop.lon,
      };
      // Auch die Route-Knoten sind Elemente der Karte: Tipp klappt die Maske ein.
      marker.on("click", () => onStopClickRef.current?.());
      marker.bindPopup(() => routePopupNode(mapStop), {
        closeButton: false,
        offset: [0, -8],
        className: "stop-popup",
        autoPan: true,
        maxWidth: 240,
      });

      marker.addTo(group);
    });
    // routePopupNode wird pro Render neu erzeugt; im Dep-Array würde der Effekt
    // bei jedem Render laufen. Die Marker hängen an `connection`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connection]);

  /*
    Haltestellen und Cluster dämpfen, solange eine Route ODER der Verlauf einer
    Abfahrt gezeigt wird: der Blick soll auf der Linie liegen. Die eigene
    Fahrspur liegt im `route`-Pane und bleibt damit ungedämpft — gedämpft wird
    genau das, was nicht zur gezeigten Fahrt gehört. Der Pane gehört Leaflet,
    deshalb per Klasse statt über React.
  */
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const pane = map.getPane("markerPane");
    if (!pane) return;
    pane.classList.toggle("fp-dimmed", Boolean(connection || tripRun));
    return () => pane.classList.remove("fp-dimmed");
  }, [connection, tripRun]);

  // Jede neu gezeigte Verbindung ins Bild holen: beim Wechsel der Option muss
  // die ganze Route sichtbar werden, nicht nur die vorherige Ansicht behalten.
  // Track the connection identity separately from sheetState to avoid double-fitting
  // when both connection and sheetState change in the same render (opening detail view).
  const fittedConnectionRef = useRef<string | null>(null);
    /* Laufender Einpass-Timer: ein neuer Lauf bricht den vorigen ab. */
  const fitTimerRef = useRef<number | undefined>(undefined);
  useEffect(() => {
    const L = LRef.current;
    const map = mapRef.current;
    /*
      Beim ZURÜCK (`connection` wird null) den gemerkten Schluessel vergessen:
      sonst bekommt dieselbe Verbindung beim erneuten Öffnen kein Einpassen
      mehr, und die Karte bleibt, wo sie beim Schliessen war.
    */
    if (!connection) {
      fittedConnectionRef.current = null;
      clearTimeout(fitTimerRef.current);
      return;
    }
    if (!L || !map) return;
    /*
      Neu einpassen nur bei neuer Verbindung, NICHT bei Sheet-State-Änderung.
      Der Sheet-State (list/detail) ändert nur den unteren Inset (peek vs. full),
      aber löst keine neue Flug-Animation aus — die Route wird einmal eingepasst
      und bleibt dann stehen. Das verhindert das "Wackeln" beim Öffnen der
      Detailansicht, wo connection und sheetState fast gleichzeitig wechseln.
    */
    const connectionKey = `${connection.depart}-${connection.arrive}-${connection.duration}`;
    if (fittedConnectionRef.current === connectionKey) return;
    fittedConnectionRef.current = connectionKey;

    const points: Array<[number, number]> = [];
    for (const leg of connection.legs) {
      points.push(...parsePath(leg.path));
      for (const stop of [leg.departure, leg.arrival]) {
        const coords = parseCoords(stop?.coords);
        if (coords) points.push([coords.lat, coords.lon]);
      }
    }
    if (points.length < 2) return;

    const bounds = L.latLngBounds(points);
    /*
      Erst nach dem Paint fitten/zentrieren: im Frame davor hat die Karte noch
      keine Maße, und fitBounds landet dann auf einem viel zu weiten Zoom.

      Der Timer wird gemerkt und bei einem neuen Lauf abgebrochen. Vorher liefen
      beide: `leftInset` wechselt, wenn das Detail aufgeht (444 -> 888), der
      Effekt startete erneut, und der zweite Lauf riss die Fahrt des ersten mit
      `map.stop()` ab — gemessen zwei `connection-fit` im Abstand von 300 ms.
    */
    clearTimeout(fitTimerRef.current);
    fitTimerRef.current = window.setTimeout(() => {
      map.invalidateSize();
      /*
        Die Route muss in den SICHTBAREN Bereich passen — links die Suchspalte
        (Desktop), oben die Suchmaske, unten das Sheet. Leaflet kann genau das
        über einen asymmetrischen Rand (`paddingTopLeft`/`paddingBottomRight`).
        Vorher rechnete hier eigener Code Zoom und Verschiebung von Hand; das
        passte nicht zuverlässig (Route lag unter dem Sheet).
        Der untere Rand wird gedeckelt: steht das Sheet ganz offen, soll die
        Route nicht in einen Streifen von 100 px gequetscht werden.
      */
      /*
        Ränder aus `fitPadding`: EINE Regel für Route und Etappe. Vorher rechnete
        dieser Effekt symmetrisch um die Sheet-Unterkante, der Etappen-Effekt um
        die Mitte des sichtbaren Streifens — bei gleichem Sheet kam deshalb ein
        anderer Ausschnitt heraus.
      */
      const padding = fitPadding(boxOf(map), {
        left: leftInsetRef.current,
        top: topInsetRef.current,
        bottom: bottomInsetLiveRef.current,
      });
      map.stop();
      const leafletPadding = {
        paddingTopLeft: padding.topLeft,
        paddingBottomRight: padding.bottomRight,
      };
      if (reducedMotion()) map.fitBounds(bounds, { ...leafletPadding, animate: false });
      else map.flyToBounds(bounds, { ...leafletPadding, ...FLY });
      refresh();
    }, 200);
    // refresh wird pro Render neu erzeugt — im Dep-Array liefe der Effekt endlos.
    // `leftInset` fehlt absichtlich: es verschiebt nur den Rand und wechselt
    // beim Aufgehen des Details (444 -> 888). Stand es hier, flog die Karte
    // direkt nach dem Einpassen ein zweites Mal.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connection]);
  /*
    Bewusst NICHT in den Abhaengigkeiten:
      - bottomInset: peek/full darf die Route nicht neu einpassen
      - sheetState: Wechsel list->detail ebenso
      - topInset: wird beim naechsten echten Anlass mitgerechnet
    Sonst flog die Karte beim Aufziehen des Sheets noch einmal.
  */

  /*
    Etappen-Fokus: Tipp auf einen Leg in den Verbindungsdetails zoomt genau
    diesen Abschnitt ins Bild; ein zweiter Tipp (Index wieder null) passt die
    ganze Route erneut ein.

    Bewusst ein EIGENER Effekt: der Routen-Effekt oben ist an die Verbindung
    gekoppelt und würde sonst bei jedem Fokuswechsel erneut die ganze Route
    einpassen. `lastFocusRef` merkt sich, ob überhaupt ein Fokuswechsel auf
    DERSELBEN Verbindung passiert ist — nach einem Verbindungswechsel passt
    allein der Routen-Effekt ein, hier bleibt es still.
  */
  const lastFocusRef = useRef<{ key: string; leg: number | null } | null>(null);
  useEffect(() => {
    const L = LRef.current;
    const map = mapRef.current;
    /*
      Beim Zurück (`connection` null) nichts tun — aber den Fokus merken
      vergessen, sonst gilt der nächste Aufbau als „kein Wechsel" und die
      Route wird ungefragt eingepasst.
    */
    if (!connection) {
      lastFocusRef.current = null;
      return;
    }
    if (!L || !map) return;
    const key = `${connection.depart}-${connection.arrive}-${connection.duration}`;
    const prev = lastFocusRef.current;
    lastFocusRef.current = { key, leg: focusedLegIndex };
    /*
      Neue Verbindung: der Routen-Effekt übernimmt das Einpassen. Auch beim
      ersten Lauf bleibt es hier still (`prev` null) — vorher lief der Effekt
      dann durch und passte die Route ein ZWEITES Mal ein, gemessen 850 ms
      nach dem ersten Einpassen, mit identischer Distanz.
    */
    if (!prev || prev.key !== key) return;

    const leg =
      focusedLegIndex == null ? null : connection.legs[focusedLegIndex] ?? null;
    const points: Array<[number, number]> = [];
    if (leg) {
      points.push(...parsePath(leg.path));
      for (const stop of [leg.departure, leg.arrival]) {
        const coords = parseCoords(stop?.coords);
        if (coords) points.push([coords.lat, coords.lon]);
      }
    } else {
      // Zurück auf die ganze Route (Fokus aufgehoben).
      for (const l of connection.legs) {
        points.push(...parsePath(l.path));
        for (const stop of [l.departure, l.arrival]) {
          const coords = parseCoords(stop?.coords);
          if (coords) points.push([coords.lat, coords.lon]);
        }
      }
    }
    if (points.length === 0) return;

    window.setTimeout(() => {
      map.invalidateSize();
      const size = boxOf(map);
      const padding = fitPadding(size, {
        left: leftInsetRef.current,
        top: topInsetRef.current,
        bottom: bottomInsetLiveRef.current,
      });
      // Ein einzelner Punkt (kurzer Fußweg ohne Geometrie) hätte keine
      // Ausdehnung — dann auf den Punkt fliegen statt fitBounds.
      if (points.length === 1) {
        flyToStrip(map, { lat: points[0][0], lon: points[0][1] }, focusZoom, padding.strip, focusX(size, leftInsetRef.current));
        refresh();
        return;
      }
      const bounds = L.latLngBounds(points);
      map.stop();
      /* Die senkrechte Mitte kommt aus `fitPadding` (oben im Effekt gerechnet):
         Streifen zwischen Suchmaske und Sheet, nicht Kartenmitte. */
      markMove(focusedLegIndex == null ? "connection-fit" : "leg-focus");
      /*
        Dauer nach der Sprungweite: `getBoundsZoom` sagt, welche Stufe noetig
        waere — der Abstand zur aktuellen Stufe bestimmt, wie lange gefahren
        wird. Ein Sprung ueber fuenf Stufen in 0,75 s wirkte wie ein Ruck.
      */
      const noetig = map.getBoundsZoom(bounds, false, L.point(0, 0));
      const dauer = flyDuration(noetig - map.getZoom());
      const leafletPadding = {
        paddingTopLeft: padding.topLeft,
        paddingBottomRight: padding.bottomRight,
      };
      if (reducedMotion()) map.fitBounds(bounds, { ...leafletPadding, maxZoom: LEG_MAX_ZOOM, animate: false });
      else map.flyToBounds(bounds, { ...leafletPadding, maxZoom: LEG_MAX_ZOOM, ...FLY, duration: dauer });
      refresh();
    }, 200);
    /*
      Nur der Fokus selbst und die Verbindung. `bottomInset`/`leftInset`/
      `topInset` aendern beim Aufziehen des Sheets den sichtbaren Streifen,
      nicht den gewaehlten Abschnitt — standen sie hier, flog die Karte bei
      jeder Sheet-Bewegung erneut (gelesen werden die Refs).
    */
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusedLegIndex, connection]);

  /*
    Fahrspur der offenen Abfahrt. Sie kommt aus EFAs Haltestellensequenz
    (`XML_STOPSEQCOORD_REQUEST`) und ist die echte Linienfuehrung — genauer als
    jede Naeherung aus Start und Ziel. Endstation gefuellt, unsere Haltestelle
    als offener Ring (dieselbe Sprache wie Route und Detailansicht).

    Eingepasst wird EINMAL je Fahrt (`tripFitRef`), nicht bei jeder
    Sheet-Bewegung — sonst flog die Karte bei jedem Ziehen neu.
  */
  const tripFitRef = useRef<string | null>(null);
  useEffect(() => {
    const L = LRef.current;
    const map = mapRef.current;
    const group = tripRouteRef.current;
    if (!L || !map || !group) return;
    const key = tripRun
      ? `${tripRun.stops.length}|${tripRun.path?.length ?? 0}|${tripRun.stops[0]?.name ?? ""}`
      : null;
    if (tripFitRef.current === key) return;
    tripFitRef.current = key;
    group.clearLayers();
    // Die Halte-Ebene gehoert beiden Ansichten — vor dem Neuzeichnen leeren.
    zwischenhalteRef.current?.clearLayers();
    if (!tripRun || !key) return;

    /*
      Nicht jede Fahrt hat eine Spur (bei manchen Linien liefert EFA ein leeres
      `path`). Dann werden trotzdem die Halte gezeichnet und darauf eingepasst —
      vorher brach die ganze Anzeige ab und die Karte blieb leer.
    */
    const points = parsePath(tripRun.path ?? undefined);
    const brand = token("--brand");
    const surface = token("--surface");
    const muted = token("--ink-muted");

    const mitCoords = tripRun.stops.filter((stop) => stop.coords);
    const unserer = mitCoords.find((stop) => tripStopId && stop.id === tripStopId) ?? null;
    /*
      Spur am Standort teilen: alles davor ist gefahren (grau), alles danach
      liegt noch vor dem Fahrzeug (Markenfarbe). Der Schnittpunkt ist der
      naechste Spurpunkt zur eigenen Haltestelle — die Spur selbst kennt keine
      Haltestellen.
    */
    const schnitt =
      unserer?.coords != null
        ? nearestPathIndex(points, parseCoords(unserer.coords) ?? { lat: 0, lon: 0 })
        : -1;
    const strecken =
      points.length < 2
        ? []
        : schnitt > 0 && schnitt < points.length - 1
          ? [
              { teil: points.slice(0, schnitt + 1), color: muted, opacity: 0.5 },
              { teil: points.slice(schnitt), color: brand, opacity: 0.85 },
            ]
          : [{ teil: points, color: brand, opacity: 0.85 }];
    for (const strecke of strecken) {
      if (strecke.teil.length < 2) continue;
      // Ebenfalls weiss umrandet — dieselbe Regel fuer jede Linie.
      const { umrandung, linie } = linienStile({
        color: strecke.color,
        weight: 6,
        opacity: strecke.opacity,
      });
      L.polyline(strecke.teil, umrandung).addTo(group);
      L.polyline(strecke.teil, linie).addTo(group);
    }

    /*
      Der GANZE Verlauf auf der Karte: jeder Halt der Fahrt als Punkt, von der
      ersten bis zur letzten Station. Damit ist die Fahrt als Ganzes lesbar —
      Anfang, Ende und dazwischen die Halte; die Linienfuehrung allein zeigt
      nicht, wo gehalten wird.
    */
    mitCoords.forEach((stop, index) => {
      const parsed = parseCoords(stop.coords);
      if (!parsed) return;
      const istStart = index === 0;
      const istZiel = index === mitCoords.length - 1;
      const istUnserer = stop === unserer;
      /*
        Sprache wie in der Detailansicht: Anfang = offener Ring, Ende =
        gefuellter Punkt. Unsere Haltestelle (dort steht das Fahrzeug) hebt
        sich mit heller Umrandung ab, alles andere sind kleine gedaempfte
        Haltepunkte.
      */
      /*
        Gefahrene Halte grau, kommende in der Markenfarbe — dieselbe Aussage
        wie in der Liste. Anfang bleibt ein Ring, Ende ein gefuellter Punkt.
      */
      /*
        Nur die drei hervorgehobenen Halte (Standort, Anfang, Ziel) liegen
        immer sichtbar in der Hauptebene. Alle uebrigen sind Zwischenhalte
        (neutral, wie in den Details) und verschwinden beim Herauszoomen genau
        wie die Halte der Verbindungen — und was gefahren ist, sagt die Farbe
        der Linie.
      */
      if (!istUnserer && !istZiel && !istStart) {
        L.circleMarker([parsed.lat, parsed.lon], {
          pane: LINE_PANE_STOPS,
          ...zwischenhaltStil(),
        }).addTo(zwischenhalteRef.current ?? group);
        return;
      }
      const stil = istUnserer
        ? { radius: 7, color: surface, fillColor: brand, weight: 3 }
        : istZiel
          ? { radius: 8, color: brand, fillColor: brand, weight: 4 }
          : { radius: 6, color: muted, fillColor: surface, weight: 3 };
      L.circleMarker([parsed.lat, parsed.lon], {
        pane: LINE_PANE_STOPS,
        fillOpacity: 1,
        interactive: false,
        ...stil,
      }).addTo(group);
    });

    // Ohne Spur die Halte einpassen, damit die Fahrt trotzdem im Bild liegt.
    const einpassen: Array<[number, number]> = points.length > 1
      ? points
      : mitCoords.map((stop) => parseCoords(stop.coords)).filter((c): c is { lat: number; lon: number } => c !== null).map((c) => [c.lat, c.lon] as [number, number]);
    if (einpassen.length === 0) return;

    window.setTimeout(() => {
      map.invalidateSize();
      map.stop();
      /*
        Zoom SELBST rechnen statt `fitBounds` zu vertrauen.

        `fitBounds` mit `maxZoom` begrenzt nur, wie NAH es herangeht — bei
        kurzen Strecken greift das, bei langen nicht. Gemessen an Neumarkt–
        Bozen: die Route fuellte den Bildschirm von oben bis unten, obwohl
        der Zoom schon 13 war. Der Grund ist die Hoehe: der sichtbare Streifen
        ist schmal, `fitBounds` dreht deshalb bis zum Anschlag auf.

        Hier wird stattdessen die Strecke in ihre Mitte gelegt und der Zoom
        aus der Breite bestimmt — begrenzt auf ROUTE_MAX_ZOOM.
      */
      const bounds = L.latLngBounds(einpassen);
      const mitte = bounds.getCenter();
      const ziel = Math.min(map.getBoundsZoom(bounds, false, L.point(0, 0)), ROUTE_MAX_ZOOM);
      markMove("route-fit");
      map.setView(mitte, ziel, {
        animate: !reducedMotion(),
        ...FLY,
        duration: flyDuration(ziel - map.getZoom()),
      });
      refresh();
    }, 200);
    /*
      `ready` gehoert in die Abhaengigkeiten: Karte und Ebenen entstehen erst
      im Init-Effekt. Kam der Verlauf frueher, lief dieser Effekt ins Leere —
      und ohne erneuten Lauf blieb die Spur ungezeichnet.
    */
    // refresh wird pro Render neu erzeugt — im Dep-Array liefe der Effekt endlos.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tripRun, tripStopId, ready]);

  /*
    Eigener Standort: ruhiger Punkt mit pulsierendem Ring. Liegt im eigenen
    Pane und bleibt damit sichtbar, egal was die Karte sonst zeigt.
  */
  const userMarkerRef = useRef<Marker | null>(null);
  useEffect(() => {
    const L = LRef.current;
    const map = mapRef.current;
    if (!L || !map) return;
    const coords = parseCoords(userLocation);
    if (!coords) {
      userMarkerRef.current?.remove();
      userMarkerRef.current = null;
      return;
    }
    if (!userMarkerRef.current) {
      userMarkerRef.current = L.marker([coords.lat, coords.lon], {
        pane: "user",
        icon: L.divIcon({
          className: "user-dot",
          html: '<span class="user-dot__pulse" aria-hidden="true"></span><span class="user-dot__core" aria-hidden="true"></span>',
          // Muss zur Optik passen (18 px in globals.css): sonst sitzt der
          // Punkt neben dem Ring und beide neben der echten Position.
          iconSize: [18, 18],
          iconAnchor: [9, 9],
        }),
        title: t("map.ownLocation"),
        alt: t("map.ownLocation"),
        /*
          Tippbar: der eigene Standort soll als Start in die Suche gehen
          koennen. Ohne `interactive` fiel der Tipp durch bis zur Karte und
          setzte dort einen Kartenpunkt.
        */
        interactive: Boolean(onUserLocationPickRef.current),
        keyboard: Boolean(onUserLocationPickRef.current),
      }).addTo(map);
      // Ein Tipp auf den eigenen Punkt oeffnet keine Blase und setzt keinen
      // Kartenpunkt; er geht denselben Weg wie der Ortungs-Knopf.
      userMarkerRef.current.on("click", () => {
        markerClickRef.current = true;
        window.setTimeout(() => {
          markerClickRef.current = false;
        }, 0);
        onUserLocationPickRef.current?.();
      });
    } else {
      userMarkerRef.current.setLatLng([coords.lat, coords.lon]);
    }
    /*
      Ein bestehender Marker wird nur verschoben. Das reicht fuer den Standort-
      Punkt (Marke und Puls haengen an der CSS-Klasse, nicht an Props) — der
      rote Ring des frueheren Folgemodus kam genau deshalb nie an, sobald der
      Marker schon stand.
    */
  }, [userLocation, ready, t]);

  /*
    Kein Routenbild, aber ein Fokuspunkt (Abfahrtsmodus): die Haltestelle bzw.
    der eigene Standort wird gezeigt und exakt in die Mitte des SICHTBAREN
    Kartenbereichs gelegt — das Sheet ist im Modus immer „peek“ und deckt den
    unteren Teil ab. `setView` allein zentriert auf die volle Kartenhöhe, dann
    liegt der Punkt hinter dem Sheet.
  */
  useEffect(() => {
    const map = mapRef.current;
    const coords = parseCoords(focusPoint);
    /*
      Der Fahrzeugverlauf hat Vorrang: er passt die ganze Fahrspur ein. Ohne
      diese Sperre zentrierte der Fokuspunkt (Abfahrtsmodus, Zoom 17) die Karte
      kurz danach wieder auf die Haltestelle — die Spur lag dann ausserhalb,
      und beim Aufziehen des Sheets passierte das wegen `bottomInset` erneut.
    */
    if (!map || !coords || connection || tripRun) return;
    /*
      Gemerkt wird der START des Timers: der Effekt laeuft nach 200 ms noch
      einmal (Verbindung aufgegangen -> `connection` neu), und dann steht
      `connection` schon, waehrend der Timer des ersten Laufs noch laeuft. Ohne
      diese Sperre zentrierte der Fokuspunkt die Karte UEBER die eben
      eingepasste Route — gemessen als `stop-focus` mit fuenf Zoomstufen beim
      Oeffnen einer Verbindung.
    */
    const apply = () => {
      const size = boxOf(map);
      /*
        Sichtbarer Streifen, direkt am DOM gemessen (Suchmaske oben, Sheet
        unten) — und begrenzt wie beim Einpassen (`clampBottomInset`), sonst
        stand der Fokuspunkt bei ganz offenem Sheet unter dem Sheet.
      */
      const measured = bottomInsetLiveRef.current != null ? visibleStrip(map) : { top: 12, bottom: size.height };
      const limitedBottom = size.height - clampBottomInset(bottomInsetLiveRef.current, size.height);
      const strip = { top: measured.top, bottom: Math.min(measured.bottom, limitedBottom) };
      markMove("stop-focus");
      flyToStrip(map, coords, focusZoom, strip, focusX(size, leftInsetRef.current));
      refresh();
    };
    /*
      Einmal rechnen und fahren: das Ziel wird vorher bestimmt, deshalb braucht
      es keinen Korrekturlauf mehr (der war als zweiter Sprung sichtbar).
    */
    /* Kennzeichen dieses Laufs: nur der aktuelle Timer darf zentrieren. */
    const tokenFor = focusToken;
    focusTokenRef.current = tokenFor;
    const start = window.setTimeout(() => {
      /*
        Sperre erst HIER, zur Laufzeit: beim Start des Timers ist die Verbindung
        oft noch nicht da (der Klick auf eine Zeile und das Setzen von
        `connection` passieren im selben Render). Zwischen Start und Ablauf
        kann der Nutzer eine Verbindung oeffnen — dann gehoert die Kamera der
        Route, nicht dem Standort. Vorher zentrierte der Standort die Karte
        ueber die eben eingepasste Route (gemessen: fuenf Zoomstufen).
      */
      /*
        Kein Standort-Fokus, wenn inzwischen eine Verbindungssuche laeuft: die
        Haltestelle im Startfeld ist dann nur ein Suchfeld-Inhalt, kein Ziel
        der Karte. Der Effekt startet frueher (focusPoint gesetzt), der Timer
        laeuft 200 ms spaeter — hier zaehlt der Zustand zur LAUFZEIT.
        `suchenLaufenRef` spiegelt "beide Felder gesetzt".
      */
      /*
        Zur LAUFZEIT pruefen, nicht beim Start des Effekts: der Effekt feuert,
        sobald nur der START gesetzt ist (Abfahrtsmodus), sein Timer laeuft
        200 ms spaeter. Waehlt der Nutzer in der Zwischenzeit ein Ziel, gehoert
        die Kamera der Route — gemessen 28.10.: `stop-focus` bei 9,4 s,
        `changeForm` mit beiden Feldern erst bei 11,0 s.
      */
      if (connectionRef.current || tripRunRef.current || sucheLaeuftRef.current) return;
      /*
        Und nicht, wenn der Fokus waehrend dieses Timers ueberholt wurde: ein
        Kartenpunkt (oder ein neuer Standort) hat den alten Punkt abgeloest.
        Der Effekt laeuft dann erneut und raeumt den alten Timer weg; das
        Kennzeichen deckt zusaetzlich den Fall ab, dass `onFocusDone` nie kam,
        weil der Verbraucher ihn inzwischen verworfen hat.
      */
      if (focusTokenRef.current !== tokenFor) return;
      apply();
      onFocusDoneRef.current?.();
    }, reducedMotion() ? 0 : 200);
    return () => window.clearTimeout(start);
    /*
      `bottomInset` und `leftInset` fehlen absichtlich: das Aufziehen des
      Sheets aendert nur den sichtbaren Streifen, nicht den Fokuspunkt. Standen
      sie hier, rechnete die Karte bei jeder Sheet-Bewegung neu und flog erneut
      — gegen den eigenen Kommentar weiter oben. Gelesen werden die aktuellen
      Werte ueber die Refs.
    */
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusPoint, focusZoom, connection, ready, focusToken]);
  // `topInset` (Höhe der Suchmaske) steht bewusst NICHT in den Abhängigkeiten:
  // Maske auf/zu darf die Karte nicht verschieben — sie geht nur in die Rechnung ein.

  // Route geändert: Linien/Hervorhebungen neu zeichnen. Bewusst NICHT bei
  // activeIds/activeStops — ein Neuaufbau der Marker würde ein offenes
  // Haltestellen-Popup zerstören (es verschwand nach dem ersten Tipp).
  useEffect(() => {
    draw();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connection]);

  return (
    <div className={cn("absolute inset-0", className)}>
      <div ref={containerRef} className="absolute inset-0" aria-label={t("shell.ariaMap")} role="application" />
      <p className="pointer-events-none absolute bottom-2 left-3 z-10 text-[11px] text-[var(--ink-muted)]">
        {belowZoom ? t("map.zoomForStops") : t("map.stopsInView", { count })}
      </p>
    </div>
  );
}
