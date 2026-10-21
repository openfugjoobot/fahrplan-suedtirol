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
import { StopPopover } from "./StopPopover";
import { loadStopsInBounds, type Bounds } from "./useMapStops";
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

interface PopoverState {
  stop: MapStop;
  x: number;
  y: number;
  /** Per Klick/Tipp geöffnet — bleibt offen, bis man woanders hinklickt. */
  pinned?: boolean;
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

  const [popover, setPopover] = useState<PopoverState | null>(null);
  // Handler an den Leaflet-Markern bleiben über Render hinweg bestehen — sie
  // lesen den aktuellen Wert deshalb über die Ref.
  const popoverRef = useRef<PopoverState | null>(null);
  popoverRef.current = popover;
  /** Marker wurde gerade angetippt — Karten-Handler soll dann nicht reagieren. */
  const markerClickRef = useRef(false);
  /** Aktueller Stop-Auswahl-Callback (Popup-Handler bleiben sonst veraltet). */
  const onSetStopRef = useRef(onSetStop);
  onSetStopRef.current = onSetStop;
  /** Haltestelle angetippt — dieselbe Wirkung wie ein Klick auf die Karte. */
  const onStopClickRef = useRef(onStopClick);
  /** Zähler: während des Zentrierens das Popover nicht schließen. */
  const suppressCloseRef = useRef(0);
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
   * Baut alle Haltestellen-Marker einmal neu. Läuft beim Laden eines
   * Ausschnitts und wenn sich die aktive Auswahl ändert — nicht bei Hover.
   */
  const draw = () => {
    const L = LRef.current;
    const map = mapRef.current;
    const cluster = clusterRef.current;
    if (!L || !map || !cluster) return;

    cluster.clearLayers();
    markerIndex.current.clear();

    const { stops, activeStops: actives } = stateRef.current;
    // Alle Haltestellen gleich behandelt — keine Zuordnung zur Verbindung mehr.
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
        Eine Fläche für alles: Hover zeigt das Popover, Klick pinnt es fest
        (mobil gibt es kein Hover). Früher lag zusätzlich ein Leaflet-Popup
        darüber — damit standen zwei Kästen mit gleichem Inhalt untereinander.
      */
      const openPopoverFor = (markerRef: Marker, pinned: boolean) => {
        const map = mapRef.current;
        if (!map) return;
        const point = map.latLngToContainerPoint(markerRef.getLatLng());
        setHover(stop, markerRef);
        setPopover({ stop, x: point.x, y: point.y - 12, pinned });
      };
      marker.on("mouseover", () => {
        if (popoverRef.current?.pinned) return;
        openPopoverFor(marker, false);
      });
      marker.on("focus", () => {
        if (popoverRef.current?.pinned) return;
        openPopoverFor(marker, false);
      });
      marker.on("mouseout", () => {
        if (popoverRef.current?.pinned) return;
        clearHover(marker, stop.mot);
      });
      marker.on("blur", () => {
        if (popoverRef.current?.pinned) return;
        clearHover(marker, stop.mot);
      });
      marker.on("click", () => {
        markerClickRef.current = true;
        window.setTimeout(() => {
          markerClickRef.current = false;
        }, 0);
        openPopoverFor(marker, true);
        onStopClickRef.current?.();
        /*
          Haltestelle zentrieren — aber im sichtbaren Bereich über dem Sheet,
          nicht in der Mitte der vollen Kartenhöhe. Zoom bleibt, damit man den
          Kontext nicht verliert.
        */
        const map = mapRef.current;
        if (map) {
          const size = map.getSize();
          const inset = Math.max(0, bottomInsetRef.current ?? 0);
          const padTop = Math.max(0, topInsetRef.current ?? 0) + 12;
          const targetY = padTop + Math.max(120, size.y - inset - padTop) / 2;
          const point = map.latLngToContainerPoint(marker.getLatLng());
          suppressCloseRef.current += 1;
          map.once("moveend", () => {
            suppressCloseRef.current = Math.max(0, suppressCloseRef.current - 1);
            // Position des Popovers nach dem Verschieben nachziehen.
            const p = map.latLngToContainerPoint(marker.getLatLng());
            setPopover({ stop, x: p.x, y: Math.max(0, p.y - 12), pinned: true });
          });
          map.panBy(
            [Math.round(point.x - size.x / 2), Math.round(point.y - targetY)],
            { animate: true, duration: 0.4 },
          );
        }
        // (Maske schließen steht oben, direkt nach dem Öffnen des Popovers.)
      });

      markerIndex.current.set(stop.id, { marker, stop });
      return marker;
    };

    for (const stop of stops) markers.push(makeMarker(stop));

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
    }

    cluster.addLayers(markers);
    applyLabels();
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
    setPopover(null);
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
      map.on("movestart", () => {
        if (suppressCloseRef.current > 0) return;
        setPopover(null);
      });
      map.on("zoomstart", () => {
        if (suppressCloseRef.current > 0) return;
        setPopover(null);
      });
      map.on("moveend", refresh);
      map.on("zoomend", () => {
        applyLabels();
        refresh();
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

    const stops: Array<{ lat: number; lon: number; name: string }> = [];

    for (const leg of connection.legs) {
      const path = parsePath(leg.path);
      if (path.length > 1) {
        // Jede Etappe in der Farbe ihres Verkehrsmittels — wie Badge und Detail.
        // Legs liefern mode.type statt motType.
        const legKind = motKindForLeg(leg);
        const legColor = motColorValue(legKind);
        L.polyline(path, { pane: "route", weight: 5, color: legColor, opacity: 0.85, lineCap: "round" }).addTo(group);
      }
      const from = parseCoords(leg.departure?.coords);
      const to = parseCoords(leg.arrival?.coords);
      if (from) stops.push({ ...from, name: leg.departure?.name ?? "" });
      if (to) stops.push({ ...to, name: leg.arrival?.name ?? "" });
    }

    stops.forEach((stop, index) => {
      const isEnd = index === stops.length - 1;
      L.circleMarker([stop.lat, stop.lon], {
        pane: "route",
        radius: isEnd ? 7 : 5,
        color: brand,
        fillColor: isEnd ? brand : surface,
        fillOpacity: 1,
        weight: 3,
      })
        .bindTooltip(stop.name, { direction: "top", offset: [0, -8], className: "stop-label" })
        .addTo(group);
    });
    void ink;
  }, [connection]);

  // Jede neu gezeigte Verbindung ins Bild holen: beim Wechsel der Option muss
  // die ganze Route sichtbar werden, nicht nur die vorherige Ansicht behalten.
  const fittedRoute = useRef<Connection | null>(null);
  useEffect(() => {
    const L = LRef.current;
    const map = mapRef.current;
    if (!L || !map || !connection) return;
    if (fittedRoute.current === connection) return;
    // Erst als erledigt markieren, wenn die Karte wirklich da ist.
    fittedRoute.current = connection;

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
        const targetX = padX + visibleW / 2;
        const targetY = padTop + visibleH / 2;
        map.panBy([Math.round(center.x - targetX), Math.round(center.y - targetY)], { animate: false });
      };

      map.fitBounds(bounds, { padding: [padX, padX], animate: false });
      // Zweimal nachrechnen: nach dem ersten Zoom stimmen Pixelmaße neu.
      fitVisible();
      fitVisible();
      refresh();
    }, 200);
  }, [connection, bottomInset, topInset]);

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
      const targetX = size.x / 2;
      const targetY = padTop + visibleH / 2;
      map.panBy([Math.round(point.x - targetX), Math.round(point.y - targetY)], { animate: false });
      refresh();
    }, 200);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusPoint, focusZoom, connection, bottomInset, topInset]);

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
      {popover && (
        <div
          /*
            `z-[500]`: Leaflet vergibt seinen Panes eigene z-Indizes (Marker 600,
            Popup 700). Mit z-30 lag das Popover unter Kacheln und Markern —
            es war da, nur unsichtbar.
            `pointer-events-auto`: die Karte selbst ist klickdurchlässig.
          */
          className="pointer-events-auto absolute z-[500] -translate-x-1/2 -translate-y-full pb-2"
          // Horizontal geklemmt: der 208px breite Kasten darf nicht aus dem
          // Kartenrand laufen (halbe Breite = 104px + Rand).
          style={{
            left: `clamp(112px, ${popover.x}px, calc(100% - 112px))`,
            top: popover.y,
          }}
        >
          <StopPopover
            stop={popover.stop}
            onSetStart={(stop) => {
              onSetStop?.("start", stop);
              setPopover(null);
            }}
            onSetTarget={(stop) => {
              onSetStop?.("target", stop);
              setPopover(null);
            }}
          />
        </div>
      )}
    </div>
  );
}
