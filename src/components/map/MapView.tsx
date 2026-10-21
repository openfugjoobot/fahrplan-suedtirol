"use client";

import { useEffect, useRef, useState } from "react";
import type { Layer as LeafletLayer, LayerGroup, Map as LeafletMap, Marker, MarkerClusterGroup } from "leaflet";
import type { Connection } from "@/domain/connection";
import type { MapStop } from "./toMapStops";
import { motColor, motKind, motKindFromCode, motKindFromModeType } from "@/components/ui/mot";
import { StopPopover } from "./StopPopover";
import { loadStopsInBounds, type Bounds } from "./useMapStops";
import { cn } from "@/lib/cn";

type Layer = "standard" | "satellite" | "topographic" | "contrast";

const LAYERS: Record<Layer, { url: string; attribution: string }> = {
  standard: {
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}",
    attribution: "&copy; Esri &copy; OpenStreetMap",
  },
  satellite: {
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    attribution: "&copy; Esri &copy; Maxar",
  },
  topographic: {
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}",
    attribution: "&copy; Esri &copy; OpenStreetMap",
  },
  contrast: {
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}",
    attribution: "&copy; Esri &copy; OpenStreetMap",
  },
};

const STOPS_ZOOM = 11;
const LABEL_ZOOM = 14;
const PAN_DEBOUNCE_MS = 250;

function parsePath(path?: string): Array<[number, number]> {
  if (!path) return [];
  return path
    .split(/\s+/)
    .map((pair) => pair.split(","))
    .filter((pair) => pair.length === 2)
    .map(([lon, lat]) => [Number(lat), Number(lon)] as [number, number])
    .filter(([lat, lon]) => Number.isFinite(lat) && Number.isFinite(lon));
}

/** EFA liefert "lon,lat"; Leaflet erwartet [lat, lon]. */
function parseCoords(coords?: string | null): { lat: number; lon: number } | null {
  if (!coords) return null;
  const [lon, lat] = coords.split(",").map(Number);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  return { lat, lon };
}

/** Zoom auf die Grenzen der Karte begrenzen (Leaflet erlaubt fractional). */
function clampZoom(map: LeafletMap, zoom: number): number {
  const min = map.getMinZoom();
  const max = map.getMaxZoom();
  return Math.min(Number.isFinite(max) ? max : zoom, Math.max(Number.isFinite(min) ? min : zoom, zoom));
}

/**
 * Punkt-Icon einer Haltestelle; Farbe kommt aus den Tokens und zeigt das
 * Verkehrsmittel (Bus, Zug, Seilbahn, Fußweg). Hover hebt den Punkt an.
 * Es gibt keine Dämpfung mehr: alle Haltestellen im Ausschnitt sind gleich
 * sichtbar, unabhängig davon, ob eine Verbindung offen ist.
 */
function dotIcon(L: typeof import("leaflet"), hovered: boolean, mot?: string) {
  // Klickziel mindestens 24 px (WCAG 2.2 target-size); der sichtbare Punkt bleibt klein.
  const dot = hovered ? 13 : 11;
  const box = 24;
  const color = motColor(motKind(mot)).includes("var(")
    ? token(motColor(motKind(mot)).slice(4, -1))
    : motColor(motKind(mot));
  return L.divIcon({
    className: "stop-dot stop-dot--hit",
    html: `<span style="background:${color};width:${dot}px;height:${dot}px"></span>`,
    iconSize: [box, box],
    iconAnchor: [box / 2, box / 2],
  });
}

/** SVG in Leaflet versteht keine CSS-Variablen — Tokens einmal auflösen. */
function token(name: string): string {
  if (typeof window === "undefined") return "";
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

type LayerRef = LeafletLayer & { bringToBack?: () => void };

interface MapViewProps {
  activeStops: MapStop[];
  activeIds?: Array<string | null | undefined>;
  connection?: Connection | null;
  layer?: Layer;
  onSetStop?: (kind: "start" | "target", stop: MapStop) => void;
  /** Klick/Tipp auf die freie Karte (nicht auf einen Marker). */
  onMapClick?: () => void;
  /**
   * Anteil der Kartenhöhe, den das mobile Sheet unten belegt. Gesetzt heißt:
   * Route im oberen Drittel zentrieren statt frei einzupassen.
   */
  bottomInset?: number;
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
}

/**
 * Karte mit Haltestellen-Ebene: laden nach Ausschnitt, ab Zoom 15 beschriften,
 * aktive Haltestellen voll, alle anderen ausgegraut, Hover hebt hervor.
 */
export function MapView({
  activeStops,
  activeIds = [],
  onMapClick,
  bottomInset,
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
  /** Marker wurde gerade angetippt — Karten-Handler soll dann nicht reagieren. */
  const markerClickRef = useRef(false);
  /** Aktueller Stop-Auswahl-Callback (Popup-Handler bleiben sonst veraltet). */
  const onSetStopRef = useRef(onSetStop);
  onSetStopRef.current = onSetStop;
  const [belowZoom, setBelowZoom] = useState(true);
  const [count, setCount] = useState(0);

  // Aktuelle Werte für den asynchronen Ladepfad.
  const stateRef = useRef({ stops: [] as MapStop[], activeIds, activeStops, connection, hovered: null as string | null });
  stateRef.current = { stops: stateRef.current.stops, activeIds, activeStops, connection, hovered: stateRef.current.hovered };

  /**
   * Inhalt des Leaflet-Popups: Name, Ort und die beiden Aktionen. Wird als
   * DOM-Knoten gebaut, damit die Klicks direkt den Callback erreichen.
   */
  const stopPopupNode = (L: typeof import("leaflet"), stop: MapStop): HTMLElement => {
    const wrap = document.createElement("div");
    wrap.className = "stop-popup__body";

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

    const row = document.createElement("div");
    row.className = "stop-popup__actions";

    const startBtn = document.createElement("button");
    startBtn.type = "button";
    startBtn.className = "stop-popup__btn";
    startBtn.textContent = "Als Start";
    startBtn.addEventListener("click", (event) => {
      event.preventDefault();
      L.DomEvent.stopPropagation(event);
      onSetStopRef.current?.("start", stop);
      mapRef.current?.closePopup();
    });

    const targetBtn = document.createElement("button");
    targetBtn.type = "button";
    targetBtn.className = "stop-popup__btn stop-popup__btn--primary";
    targetBtn.textContent = "Als Ziel";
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

      marker.on("mouseover", () => setHover(stop, marker));
      marker.on("focus", () => setHover(stop, marker));
      marker.on("mouseout", () => clearHover(marker, stop.mot));
      marker.on("blur", () => clearHover(marker, stop.mot));
      // Klick: Leaflet reicht das DOM-Event mit; Container-Punkt daraus ableiten.
      // Aktionen als echtes Leaflet-Popup: Leaflet platziert es selbst und
      // hält es innerhalb der Karte — kein Overlay-Stacking mehr.
      marker.bindPopup(() => stopPopupNode(L, stop), {
        closeButton: false,
        offset: [0, -10],
        className: "stop-popup",
        autoPan: true,
      });
      marker.on("click", () => {
        // Marker-Klick ist kein Karten-Klick (Suchmaske soll offen bleiben).
        markerClickRef.current = true;
        window.setTimeout(() => {
          markerClickRef.current = false;
        }, 0);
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
    marker.setTooltipContent(stop.name);
    marker.openTooltip();
  };

  const clearHover = (marker: Marker, mot?: string) => {
    stateRef.current.hovered = null;
    marker.setIcon(dotIcon(LRef.current!, false, mot));
    marker.closeTooltip();
  };

  /**
   * Labels stehen nicht mehr dauerhaft an jeder Haltestelle: sie erscheinen
   * nur bei Hover, Fokus (Tastatur) oder Klick. Der Tooltip wird einmalig
   * gebunden, nicht permanent.
   */
  const applyLabels = () => {
    for (const { marker, stop } of markerIndex.current.values()) {
      if (marker.getTooltip()) continue;
      marker.bindTooltip(stop.name, {
        direction: "bottom",
        offset: [0, 6],
        className: "stop-label",
      });
    }
  };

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
      const map = L.map(containerRef.current, { zoomControl: false, center: [46.4983, 11.3548], zoom: 14 });
      tileRef.current = L.tileLayer(LAYERS.standard.url, { attribution: LAYERS.standard.attribution, maxZoom: 16 }).addTo(map);
      // Keine Zoom-Knöpfe: mobil wäre die Fläche belegt, und Zoom läuft über
      // Pinch/Drag bzw. am Desktop über Mausrad und Doppelklick.
      // MarkerCluster: übernimmt Pane-Verwaltung und inkrementelles Hinzufügen.
      await import("leaflet.markercluster");
      // Routen liegen unter den Haltestellen, aber über den Kacheln.
      map.createPane("route");
      const routePane = map.getPane("route");
      if (routePane) routePane.style.zIndex = "420";
      routeRef.current = L.layerGroup([], { pane: "route" }).addTo(map);

      clusterRef.current = L.markerClusterGroup({
        showCoverageOnHover: false,
        spiderfyOnMaxZoom: true,
        chunkedLoading: true,
        maxClusterRadius: 48,
        disableClusteringAtZoom: 16,
        clusterPane: "markerPane",
        iconCreateFunction: (clusterGroup) => {
          const count = clusterGroup.getChildCount();
          const size = count < 10 ? 30 : count < 50 ? 36 : 42;
          return L.divIcon({
            className: "stop-cluster",
            html: `<span>${count}</span>`,
            iconSize: [size, size],
            iconAnchor: [size / 2, size / 2],
          });
        },
      }).addTo(map);
      mapRef.current = map;
      // Tipp auf die freie Karte. Callback über Ref lesen, damit die einmal
      // registrierte Handler-Funktion nicht am alten Closure hängt.
      map.on("click", () => {
        if (markerClickRef.current) return;
        onMapClickRef.current?.();
      });
      // Popover gehört zur Position auf der Karte: beim Verschieben/Zoomen schließen.
      map.on("movestart", () => setPopover(null));
      map.on("zoomstart", () => setPopover(null));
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
    const next = L.tileLayer(LAYERS[layer].url, { attribution: LAYERS[layer].attribution, maxZoom: 16 }) as LayerRef;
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
        const legKind =
          motKindFromCode(leg.code) ?? motKindFromModeType(leg.modeType) ?? motKind(leg.mot);
        const legColor = token(motColor(legKind).slice(4, -1));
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

  // Erste Verbindung einer Suche ins Bild holen — einmalig, nicht bei jeder Auswahl.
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
      // Route exakt in den SICHTBAREN Kartenbereich einpassen (über dem Sheet).
      // fitBounds allein rechnet gegen die volle Kartenhöhe; deshalb hier auf
      // Zoomebene rechnen: sichtbare Breite/Höhe in Pixel, Route in Pixel
      // projizieren und den Zoom so wählen, dass alles hineinpasst.
      const size = map.getSize();
      const inset = bottomInset && bottomInset > 0 ? bottomInset : 0;
      const padX = 24;
      const padTop = 24;
      const visibleW = Math.max(80, size.x - padX * 2);
      const visibleH = Math.max(80, size.y - inset - padTop - 24);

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
  }, [connection, bottomInset]);

  // Kein Routenbild, aber ein Fokuspunkt (Abfahrtsmodus): dorthin schauen.
  useEffect(() => {
    const map = mapRef.current;
    const coords = parseCoords(focusPoint);
    if (!map || !coords || connection) return;
    window.setTimeout(() => {
      map.invalidateSize();
      map.setView([coords.lat, coords.lon], focusZoom, { animate: false });
      refresh();
    }, 200);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusPoint, focusZoom, connection]);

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
          className="absolute z-30 -translate-x-1/2 -translate-y-full pb-2"
          // Horizontal geklemmt: der 240px breite Kasten darf nicht aus dem
          // Kartenrand laufen (halbe Breite = 120px + Rand).
          style={{
            left: `clamp(124px, ${popover.x}px, calc(100% - 124px))`,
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
