"use client";

import { useEffect, useRef, useState } from "react";
import type { Layer as LeafletLayer, LayerGroup, Map as LeafletMap, Marker, MarkerClusterGroup } from "leaflet";
import {
  LAYERS,
  PAN_DEBOUNCE_MS,
  STOPS_ZOOM,
  clampZoom,
  dotIcon,
  motColorValue,
  parseCoords,
  parsePath,
  token,
  type Layer,
} from "./mapLayer";
import type { Connection } from "@/domain/connection";
import type { MapStop } from "./toMapStops";
import { motKindForLeg } from "@/components/ui/mot";
import { loadStopsInBounds, type Bounds } from "./useMapStops";
import { nextDepartures } from "./nextDepartures";
import type { Departure } from "@/domain/departure";
import { localNow } from "@/lib/zone";
import { cn } from "@/lib/cn";


type LayerRef = LeafletLayer & { bringToBack?: () => void };

interface MapViewProps {
  activeStops: MapStop[];
  activeIds?: Array<string | null | undefined>;
  connection?: Connection | null;
  layer?: Layer;
  onSetStop?: (kind: "start" | "target", stop: MapStop) => void;
  /** Klick/Tipp auf die freie Karte (nicht auf einen Marker). */
  onMapClick?: () => void;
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
  focusZoom?: number;
  className?: string;
}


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
  focusPoint = null,
  focusZoom = 15,
  connection = null,
  layer = "standard",
  onSetStop,
  className,
}: MapViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const onMapClickRef = useRef(onMapClick);
  onMapClickRef.current = onMapClick;
  const mapRef = useRef<LeafletMap | null>(null);
  const LRef = useRef<typeof import("leaflet") | null>(null);
  const tileRef = useRef<LayerRef | null>(null);
  const clusterRef = useRef<MarkerClusterGroup | null>(null);
  const routeRef = useRef<LayerGroup | null>(null);
  const timerRef = useRef<number | undefined>(undefined);
  const runRef = useRef(0);
  const markerIndex = useRef(new Map<string, { marker: Marker; stop: MapStop }>());

  /** Per Tipp geöffnetes Popup bleibt stehen (kein Hover-Close). */
  const popoverPinnedRef = useRef(false);
  /** Haltestelle, deren Popup gerade festgepinnt ist (überlebt Redraws). */
  const pinnedStopIdRef = useRef<string | null>(null);
  /** Zählt eigene Kartenbewegungen (Zentrieren), die die Sperre nicht lösen. */
  const programmaticMoveRef = useRef(0);
  /** Marker wurde gerade angetippt — Karten-Handler soll dann nicht reagieren. */
  const markerClickRef = useRef(false);
  /** Aktueller Stop-Auswahl-Callback (Popup-Handler bleiben sonst veraltet). */
  const onSetStopRef = useRef(onSetStop);
  onSetStopRef.current = onSetStop;
  /** Haltestelle angetippt — dieselbe Wirkung wie ein Klick auf die Karte. */
  const onStopClickRef = useRef(onStopClick);

  // Insets auch in den Leaflet-Handlern aktuell halten (sie werden einmalig
  // gebunden und sehen keine neuen Props).
  const bottomInsetRef = useRef<number>(bottomInset ?? 0);
  bottomInsetRef.current = bottomInset ?? 0;
  const topInsetRef = useRef<number>(topInset ?? 0);
  topInsetRef.current = topInset ?? 0;
  const [belowZoom, setBelowZoom] = useState(true);
  const [count, setCount] = useState(0);

  // Aktuelle Werte für den asynchronen Ladepfad.
  const stateRef = useRef({ stops: [] as MapStop[], activeIds, activeStops, connection, hovered: null as string | null });
  stateRef.current = { stops: stateRef.current.stops, activeIds, activeStops, connection, hovered: stateRef.current.hovered };

  /**
   * Inhalt des Leaflet-Popups: Name plus die beiden Aktionen. Als DOM-Knoten,
   * damit die Klicks ohne React-Umweg beim Callback landen.
   */
  /** Kennung des zuletzt gezeichneten Haltestellensatzes. */
  const drawnKeysRef = useRef<string>("");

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
   * Lädt Abfahrten und patcht sie in ein offenes Popup (HTMLElement).
   * Wird vom "popupopen"-Event des Markers aufgerufen.
   */
  const loadDeparturesIntoPopup = async (stop: MapStop, target: HTMLElement) => {
    console.log("[map] 🔵 loadDeparturesIntoPopup START for", stop.id, stop.name);
    try {
      const now = localNow();
      const query = new URLSearchParams({
        stop: stop.id,
        limit: "6",
        date: now.date.replaceAll("-", ""),
        time: now.time.replace(":", ""),
      });
      console.log("[map] 🟡 FETCH START for", stop.id, "query:", query.toString());
      const response = await fetch(`/api/departures?${query}`);
      console.log("[map] 🟢 FETCH RESPONSE status:", response.status, "for", stop.id);
      if (!response.ok) {
        console.log("[map] 🔴 FETCH FAILED for", stop.id, response.status);
        return;
      }
      const body = (await response.json()) as { departures?: Departure[] };
      console.log("[map] 🟢 FETCH BODY departures count:", body.departures?.length ?? 0);
      const nowTime = localNow().time;
      const next = nextDepartures(body.departures ?? [], nowTime, 3);
      console.log("[map] 🟡 nextDepartures filtered:", next.length);
      if (next.length === 0) {
        console.log("[map] 🔴 No departures after filter for", stop.id);
        const loading = target.querySelector(".stop-popup__deps-loading");
        loading?.remove();
        return;
      }
      const loading = target.querySelector(".stop-popup__deps-loading");
      loading?.remove();

      const list = document.createElement("div");
      list.className = "stop-popup__deps";
      for (const departure of next) {
        const row = document.createElement("p");
        row.className = "stop-popup__dep";

        const time = document.createElement("span");
        time.className = "stop-popup__dep-time";
        time.textContent = departure.realtime ?? departure.planned ?? "–";

        const line = document.createElement("span");
        line.className = "stop-popup__dep-line";
        line.textContent = departure.line || departure.product;

        const destination = document.createElement("span");
        destination.className = "stop-popup__dep-dest";
        destination.textContent = departure.destination;

        row.append(time, line, destination);
        list.appendChild(row);
      }
      target.appendChild(list);
      console.log("[map] 🟢 DOM patched with", next.length, "departures for", stop.id);

      // Share-Button für diese Haltestelle
      const shareRow = document.createElement("div");
      shareRow.className = "stop-popup__share-row";
      const shareBtn = document.createElement("button");
      shareBtn.type = "button";
      shareBtn.className = "stop-popup__share-btn";
      shareBtn.textContent = "Teilen";
      shareBtn.onclick = async () => {
        const text = "Nächste Abfahrten ab " + stop.name;
        const url = window.location.href;
        try {
          if (navigator.share) {
            await navigator.share({ text, url });
          } else {
            await navigator.clipboard.writeText(text + "\n" + url);
          }
        } catch {}
      };
      shareRow.appendChild(shareBtn);
      target.appendChild(shareRow);
    } catch {
      const loading = target.querySelector(".stop-popup__deps-loading");
      loading?.remove();
    }
  };

  /**
   * Popover für Karten-Pins (Haltestellen): Header + Ladezeile, Abfahrten per
   * popupopen-Event nachladen.
   */
  const stopPopupWithDeparturesNode = (
    L: typeof import("leaflet"),
    stop: MapStop,
  ): HTMLElement => {
    const wrap = document.createElement("div");
    wrap.className = "stop-popup__body";
    wrap.appendChild(stopHeaderNode(stop));

    // Nur echte Haltestellen-IDs (660...) haben Abfahrten
    if (!/^\d{3,}$/.test(stop.id)) return wrap;

    const loading = document.createElement("p");
    loading.className = "stop-popup__deps-loading";
    loading.textContent = "Abfahrten …";
    wrap.appendChild(loading);
    wrap.dataset.stopId = stop.id;

    return wrap;
  };

  /**
   * Route-Knoten (Umstiege, Start, Ziel): nur Header, keine Abfahrten.
   */
  const routePopupNode = (L: typeof import("leaflet"), stop: MapStop): HTMLElement =>
    stopHeaderNode(stop);

  const stopPopupNode = (
    L: typeof import("leaflet"),
    stop: MapStop,
    /** Umstiegshaltestelle einer Verbindung: nur Name/Ort, keine Aktionen. */
    informative = false,
  ): HTMLElement => {
    const wrap = document.createElement("div");
    wrap.className = "stop-popup__body";

    const title = document.createElement("p");
    title.className = "stop-popup__title";
    title.textContent = stop.name;
    wrap.appendChild(title);

    // Ort klein darunter — wie in der Vorschlagsliste der Suche.
    if (stop.place) {
      const place = document.createElement("p");
      place.className = "stop-popup__place";
      place.textContent = stop.place;
      wrap.appendChild(place);
    }

    if (informative) return wrap;

    const row = document.createElement("div");
    row.className = "stop-popup__actions";

    const startBtn = document.createElement("button");
    startBtn.type = "button";
    startBtn.className = "stop-popup__btn";
    startBtn.setAttribute("aria-label", `${stop.name} als Start`);
    startBtn.textContent = "Start";
    startBtn.addEventListener("click", (event) => {
      event.preventDefault();
      L.DomEvent.stopPropagation(event);
      onSetStopRef.current?.("start", stop);
      mapRef.current?.closePopup();
    });

    const targetBtn = document.createElement("button");
    targetBtn.type = "button";
    targetBtn.className = "stop-popup__btn stop-popup__btn--primary";
    targetBtn.textContent = "Ziel";
    targetBtn.addEventListener("click", (event) => {
      event.preventDefault();
      L.DomEvent.stopPropagation(event);
      onSetStopRef.current?.("target", stop);
      mapRef.current?.closePopup();
    });

    row.append(startBtn, targetBtn);
    wrap.appendChild(row);
    return wrap;
  };

  /**
   * Baut alle Haltestellen-Marker einmal neu. Läuft beim Laden eines
   * Ausschnitts und wenn sich die aktive Auswahl ändert — nicht bei Hover.
   */
  const draw = () => {
    const L = LRef.current;
    const map = mapRef.current;
    const cluster = clusterRef.current;
    if (!L || !map || !cluster) return;

    const { stops, activeStops: actives } = stateRef.current;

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

    const makeMarker = (stop: MapStop) => {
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
        Hover öffnet das Popup, Tipp pinnt es fest.
      */
      // Kein bindPopup für Abfahrten - wir machen alles im Click-Handler
      // (bindPopup würde Popup sofort öffnen, bevor wir laden können)
      marker.on("click", () => {
        console.log("[map] 🔵 MARKER CLICK:", stop.id, stop.name);
        
        // 1. Popup synchron bauen (Header + Ladezeile)
        const wrap = document.createElement("div");
        wrap.className = "stop-popup__body";
        wrap.appendChild(stopHeaderNode(stop));
        
        const loading = document.createElement("p");
        loading.className = "stop-popup__deps-loading";
        loading.textContent = "Abfahrten …";
        wrap.appendChild(loading);
        wrap.dataset.stopId = stop.id;
        
        // 2. Popup mit synchronem Content öffnen
        marker.bindPopup(wrap, {
          closeButton: false,
          offset: [0, -10],
          className: "stop-popup",
          autoPan: false,
          maxWidth: 240,
        });
        marker.openPopup();
        
        // 3. Nach Öffnen (100ms) Abfahrten laden und in das offene Popup patchen
        window.setTimeout(() => {
          const popup = marker.getPopup();
          if (!popup) return;
          const content = popup.getContent();
          if (content instanceof HTMLElement) {
            const loading = content.querySelector(".stop-popup__deps-loading");
            if (loading) {
              console.log("[map] 🟡 click handler -> loadDeparturesIntoPopup for", stop.id);
              void loadDeparturesIntoPopup(stop, loading.parentElement!);
            }
          }
        }, 100);
      });

      // Popup nach dem Öffnen auch noch mal laden
      marker.on("popupopen", () => {
        console.log("[map] 🟢 POPUPOPEN event for", stop.id);
        const popup = marker.getPopup();
        if (!popup) return;
        const content = popup.getContent();
        if (content instanceof HTMLElement && content.dataset.stopId) {
          console.log("[map] 🟢 POPUPOPEN -> loadDeparturesIntoPopup for", content.dataset.stopId);
          void loadDeparturesIntoPopup({ ...stop, id: content.dataset.stopId }, content);
        }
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
        pinnedStopIdRef.current = stop.id;
        setHover(stop, marker);
        onStopClickRef.current?.();

        /*
          Popup nach der Bewegung öffnen. Der eigentliche Grund, warum es
          vorher verschwand, war aber nicht die Animation, sondern `refresh()`:
          es baute 250 ms nach dem Verschieben alle Marker neu und riss das
          Popup mit. Das ist oben behoben (draw() nur bei geänderter Auswahl);
          das späte Öffnen bleibt, weil es ohne Flackern sauberer aussieht.
        */
        const openWhenSettled = () => {
          window.requestAnimationFrame(() => {
            if (!popoverPinnedRef.current) return;
            if (!marker.isPopupOpen()) marker.openPopup();
          });
        };

        const map = mapRef.current;
        const size = map?.getSize();
        if (!map || !size) {
          openWhenSettled();
          return;
        }

        // Haltestelle in den sichtbaren Bereich über dem Sheet holen.
        const inset = Math.max(0, bottomInsetRef.current ?? 0);
        const padTop = Math.max(0, topInsetRef.current ?? 0) + 12;
        const targetY = padTop + Math.max(120, size.y - inset - padTop) / 2;
        const point = map.latLngToContainerPoint(marker.getLatLng());
        const dx = Math.round(point.x - size.x / 2);
        const dy = Math.round(point.y - targetY);

        // Schon mittig: keine Bewegung, also auch kein Warten.
        if (Math.abs(dx) < 2 && Math.abs(dy) < 2) {
          openWhenSettled();
          return;
        }

        programmaticMoveRef.current += 1;
        map.once("moveend", () => {
          programmaticMoveRef.current = Math.max(0, programmaticMoveRef.current - 1);
          openWhenSettled();
        });
        map.panBy([dx, dy], { animate: true, duration: 0.4 });
      });

      markerIndex.current.set(stop.id, { marker, stop });
      return marker;
    };

    // Nur fehlende Marker erzeugen; vorhandene bleiben samt Popup stehen.
    for (const stop of stops) {
      if (markerIndex.current.has(stop.id)) continue;
      markers.push(makeMarker(stop));
    }

    // Aktive Haltestellen (Start/Ziel/Zwischenziel) als eigene Ringe. Sie
    // werden weiterhin komplett neu gesetzt — sie tragen kein Popup.
    cluster.eachLayer((layer) => {
      if ((layer as unknown as { __active?: boolean }).__active) cluster.removeLayer(layer);
    });
    for (const stop of actives) {
      markers.push(
        L.marker([stop.lat, stop.lon], {
          icon: L.divIcon({
            className: "stop-dot stop-dot--active",
            html: `<span style="background:${token("--surface")};border:3px solid ${token("--brand")}"></span>`,
            iconSize: [14, 14],
            iconAnchor: [7, 7],
          }),
          title: stop.name,
          alt: stop.name,
          keyboard: true,
        }).bindTooltip(stop.name, { direction: "top", offset: [0, -10], className: "stop-label" }),
      );
      (markers[markers.length - 1] as unknown as { __active?: boolean }).__active = true;
    }

    cluster.addLayers(markers);
    applyLabels();

    /*
      markercluster.js erzeugt beim Hinzufügen die DOM-Knoten der Gruppe neu —
      auch für unveränderte Marker. Ein offenes Popup überlebt das nicht,
      deshalb nach dem Zeichnen den gepinnten Stop wieder aufmachen.
    */
    if (popoverPinnedRef.current && pinnedStopIdRef.current) {
      const entry = markerIndex.current.get(pinnedStopIdRef.current);
      if (entry) {
        window.requestAnimationFrame(() => {
          if (popoverPinnedRef.current && !entry.marker.isPopupOpen()) entry.marker.openPopup();
        });
      }
    }
    // Labels hängen an der Zoomstufe des gerenderten Ausschnitts, nicht am
    // Zeitpunkt des Aufbaus: nach dem ersten Leaflet-Frame nachziehen.
    requestAnimationFrame(() => applyLabels());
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

  /**
   * Kein zusätzlicher Leaflet-Tooltip mehr: der Name steht im Popover. Vorher
   * hing am selben Marker noch ein reiner Namenstooltip — dadurch erschienen
   * beim Überfahren zwei Kästen übereinander.
   */
  const applyLabels = () => {};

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
        next = await loadStopsInBounds(bounds, z);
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
      // Routen liegen unter den Haltestellen, aber über den Kacheln.
      map.createPane("route");
      const routePane = map.getPane("route");
      if (routePane) routePane.style.zIndex = "420";
      routeRef.current = L.layerGroup([], { pane: "route" }).addTo(map);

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
        showCoverageOnHover: false,
        spiderfyOnMaxZoom: false,
        zoomToBoundsOnClick: true,
        chunkedLoading: true,
        maxClusterRadius: 34,
        disableClusteringAtZoom: 17,
        clusterPane: "markerPane",
        iconCreateFunction: (clusterGroup) => {
          const count = clusterGroup.getChildCount();
          const size = count < 5 ? 26 : count < 20 ? 32 : count < 60 ? 38 : 44;
          return L.divIcon({
            className: `stop-cluster stop-cluster--${size}`,
            html: "<span></span>",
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
        const zoom = Math.min(map.getZoom() + 2, map.getMaxZoom());
        map.flyTo([e.latlng.lat, e.latlng.lng], zoom, { duration: 0.4 });
      }) as never);
      clusterRef.current = clusters;
      clusters.addTo(map);
      mapRef.current = map;
      // Tipp auf die freie Karte. Callback über Ref lesen, damit die einmal
      // registrierte Handler-Funktion nicht am alten Closure hängt.
      map.on("click", () => {
        if (markerClickRef.current) return;
        onMapClickRef.current?.();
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
        popoverPinnedRef.current = false;
      });
      map.on("zoomstart", () => {
        if (programmaticMoveRef.current > 0) return;
        popoverPinnedRef.current = false;
      });
      map.on("click", () => {
        popoverPinnedRef.current = false;
      });
      /*
        Ein Ladevorgang pro Bewegung, nicht zwei: `zoomend` feuert bei einer
        Zoom-Geste ZUSÄTZLICH zum `moveend`. Beide riefen `refresh()` auf,
        dadurch wurden Haltestellen doppelt geholt und zweimal gezeichnet.
        `refresh()` entprellt zwar, aber die beiden Aufrufe lagen knapp
        auseinander und der zweite Lauf verwarf die Arbeit des ersten.
        Jetzt: `moveend` lädt, `zoomend` zeichnet nur die Labels nach.
      */
      map.on("moveend", refresh);
      map.on("zoomend", () => {
        applyLabels();
      });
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
  }, [layer]);

  // Route zeichnen: Pfad je Etappe als Linie, Start/Umstieg/Ziel als Punkte.
  useEffect(() => {
    const L = LRef.current;
    const group = routeRef.current;
    if (!L || !group) return;
    group.clearLayers();
    if (!connection) return;

    const brand = token("--brand");
    const surface = token("--surface");
    const ink = token("--ink");

    const stops: Array<{ lat: number; lon: number; name: string; platform: string | null }> = [];

    for (const leg of connection.legs) {
      const path = parsePath(leg.path);
      if (path.length > 1) {
        // Jede Etappe in der Farbe ihres Verkehrsmittels — wie Badge und Detail.
        // Legs liefern mode.type statt motType.
        const legKind = motKindForLeg(leg);
        const legColor = motColorValue(legKind);
        L.polyline(path, {
          pane: "route",
          weight: 5,
          color: legColor,
          opacity: 0.85,
          lineCap: "round",
          // Fußweg gestrichelt: man sieht sofort, dass man das zu Fuß geht.
          // Längere Striche (10/8) bleiben bei Zoom 14 noch erkennbar.
          ...(legKind === "walk" ? { dashArray: "1 9", lineCap: "round" as const } : {}),
        }).addTo(group);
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
    stops.forEach((stop, index) => {
      const isStart = index === 0;
      const isEnd = index === stops.length - 1;
      const marker = L.circleMarker([stop.lat, stop.lon], {
        pane: "route",
        radius: isEnd ? 8 : isStart ? 7 : 5,
        color: brand,
        fillColor: isStart ? brand : surface,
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
      marker.bindPopup(() => routePopupNode(L, mapStop), {
        closeButton: false,
        offset: [0, -8],
        className: "stop-popup",
        autoPan: true,
        maxWidth: 240,
      });

      marker.addTo(group);
    });
    void ink;
  }, [connection]);

  /*
    Haltestellen und Cluster dämpfen, solange eine Route gezeigt wird: der
    Blick soll auf der Linie liegen. Der Pane gehört Leaflet, deshalb per
    Klasse statt über React.
  */
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const pane = map.getPane("markerPane");
    if (!pane) return;
    pane.classList.toggle("fp-dimmed", Boolean(connection));
    return () => pane.classList.remove("fp-dimmed");
  }, [connection]);

  // Jede neu gezeigte Verbindung ins Bild holen: beim Wechsel der Option muss
  // die ganze Route sichtbar werden, nicht nur die vorherige Ansicht behalten.
  const fittedRoute = useRef<string | null>(null);
  useEffect(() => {
    const L = LRef.current;
    const map = mapRef.current;
    if (!L || !map || !connection) return;
    /*
      Neu einpassen bei: neuer Verbindung ODER geänderter Sheet-Höhe.
      Vorher lief es nur bei neuer Verbindung — nach dem Tipp auf eine Zeile
      geht das Sheet auf peek zurück, die Karte rechnete aber weiter mit dem
      alten, größeren Inset und die Route lag links unter dem Sheet.
    */
    const fitKey = `${connection.depart}-${connection.arrive}-${connection.duration}-${bottomInset ?? 0}-${topInset ?? 0}`;
    if (fittedRoute.current === fitKey) return;
    fittedRoute.current = fitKey;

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
    // Erst nach dem Paint fitten/zentrieren: im Frame davor hat die Karte noch
    // keine Maße, und fitBounds landet dann auf einem viel zu weiten Zoom.
    window.setTimeout(() => {
      map.invalidateSize();
      // Bei jedem Wechsel neu einpassen: Zoom und Zentrum werden pro Option
      // frisch gerechnet, damit die ganze Route im sichtbaren Bereich liegt.
      // Route exakt in den SICHTBAREN Kartenbereich einpassen (über dem Sheet).
      // fitBounds allein rechnet gegen die volle Kartenhöhe; deshalb hier auf
      // Zoomebene rechnen: sichtbare Breite/Höhe in Pixel, Route in Pixel
      // projizieren und den Zoom so wählen, dass alles hineinpasst.
      const size = map.getSize();
      const inset = bottomInset && bottomInset > 0 ? bottomInset : 0;
      const padX = 24;
      // Oben: eingeklappte Suchmaske plus Luft. Unten: das Sheet.
      const padTop = (topInset > 0 ? topInset : 0) + 12;
      const padBottom = 24;
      const visibleW = Math.max(80, size.x - padX * 2);
      const visibleH = Math.max(80, size.y - inset - padTop - padBottom);

      const fitVisible = () => {
        // Route im aktuellen Zoom in Pixel projizieren und den Faktor bestimmen,
        // der nötig ist, damit sie in den sichtbaren Bereich passt.
        const nw = map.latLngToContainerPoint(bounds.getNorthWest());
        const se = map.latLngToContainerPoint(bounds.getSouthEast());
        const w = Math.max(1, Math.abs(se.x - nw.x));
        const h = Math.max(1, Math.abs(se.y - nw.y));
        const scale = Math.min(visibleW / w, visibleH / h);
        if (Number.isFinite(scale) && scale > 0) {
          const target = map.getZoom() + Math.log2(scale);
          map.setZoom(clampZoom(map, target), { animate: false });
        }
        // Zentrum der Route auf die Mitte des sichtbaren Bereichs legen.
        const center = map.latLngToContainerPoint(bounds.getCenter());
        /*
          Desktop: links steht die Suchspalte. Der sichtbare Kartenbereich
          beginnt erst rechts davon — Ziel ist die Mitte DIESES Bereichs,
          nicht die Mitte der ganzen Karte.
        */
        const left = Math.max(0, leftInset) + padX;
        const targetX = left + Math.max(80, size.x - left - padX) / 2;
        const targetY = padTop + visibleH / 2;
        map.panBy([Math.round(center.x - targetX), Math.round(center.y - targetY)], { animate: false });
      };

      map.fitBounds(bounds, { padding: [padX, padX], animate: false });
      // Zweimal nachrechnen: nach dem ersten Zoom stimmen Pixelmaße neu.
      fitVisible();
      fitVisible();
      refresh();
    }, 200);
  }, [connection, bottomInset, topInset, leftInset]);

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
    if (!map || !coords || connection) return;
    window.setTimeout(() => {
      map.invalidateSize();
      const zoom = clampZoom(map, focusZoom);
      map.setView([coords.lat, coords.lon], zoom, { animate: false });

      // Sichtbaren Bereich bestimmen: oben Luft, unten das Sheet.
      const size = map.getSize();
      const inset = bottomInset && bottomInset > 0 ? bottomInset : 0;
      const padTop = (topInset > 0 ? topInset : 0) + 12;
      const visibleH = Math.max(120, size.y - inset - padTop);
      // Punkt-Pixel gegen das gewünschte Zentrum verschieben.
      const point = map.latLngToContainerPoint([coords.lat, coords.lon]);
      // Wie bei der Route: auf dem Desktop rechts der Suchspalte zentrieren.
      const left = Math.max(0, leftInset) + 12;
      const targetX = left + Math.max(80, size.x - left - 12) / 2;
      const targetY = padTop + visibleH / 2;
      map.panBy([Math.round(point.x - targetX), Math.round(point.y - targetY)], { animate: false });
      refresh();
    }, 200);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusPoint, focusZoom, connection, bottomInset, topInset, leftInset]);

  // Route geändert: Linien/Hervorhebungen neu zeichnen. Bewusst NICHT bei
  // activeIds/activeStops — ein Neuaufbau der Marker würde ein offenes
  // Haltestellen-Popup zerstören (es verschwand nach dem ersten Tipp).
  useEffect(() => {
    draw();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connection]);

  return (
    <div className={cn("absolute inset-0", className)}>
      <div ref={containerRef} className="absolute inset-0" aria-label="Karte" role="application" />
      <p className="pointer-events-none absolute bottom-2 left-3 z-10 text-[11px] text-[var(--ink-muted)]">
        {belowZoom ? "Näher zoomen für Haltestellen" : `${count} Haltestellen im Ausschnitt`}
      </p>
    </div>
  );
}
