"use client";

import { useEffect, useRef, useState } from "react";
import type { Layer as LeafletLayer, LayerGroup, Map as LeafletMap, Marker, MarkerClusterGroup } from "leaflet";
import type { Connection } from "@/domain/connection";
import { partitionStops } from "./partitionStops";
import type { MapStop } from "./toMapStops";
import type { RouteStop } from "./partitionStops";
import { motColor, motKind } from "@/components/ui/mot";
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
/** Beim Einpassen der Route nicht weiter herauszoomen als hier — sonst ist die Haltestellen-Ebene aus. */
const ROUTE_MIN_ZOOM = 12;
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

/**
 * Punkt-Icon einer Haltestelle; Farbe kommt aus den Tokens und zeigt das
 * Verkehrsmittel (Bus, Zug, Seilbahn, Fußweg). Hover hebt den Punkt an.
 */
function dotIcon(L: typeof import("leaflet"), muted: boolean, hovered: boolean, mot?: string) {
  // Klickziel mindestens 24 px (WCAG 2.2 target-size); der sichtbare Punkt bleibt klein.
  const dot = muted && !hovered ? 7 : 11;
  const box = 24;
  const color = muted && !hovered ? token("--line") : motColor(motKind(mot)).includes("var(")
    ? token(motColor(motKind(mot)).slice(4, -1))
    : motColor(motKind(mot));
  return L.divIcon({
    className: `stop-dot${muted && !hovered ? " stop-dot--muted" : ""} stop-dot--hit`,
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
  /** Halte der offenen Verbindung — werden hervorgehoben, der Rest gedämpft. */
  routeStops?: RouteStop[];
  connection?: Connection | null;
  layer?: Layer;
  onSetStop?: (kind: "start" | "target", stop: MapStop) => void;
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
  routeStops = [],
  connection = null,
  layer = "standard",
  onSetStop,
  className,
}: MapViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const LRef = useRef<typeof import("leaflet") | null>(null);
  const tileRef = useRef<LayerRef | null>(null);
  const clusterRef = useRef<MarkerClusterGroup | null>(null);
  const routeRef = useRef<LayerGroup | null>(null);
  const timerRef = useRef<number | undefined>(undefined);
  const runRef = useRef(0);
  const routeStopsRef = useRef<RouteStop[]>([]);
  const markerIndex = useRef(new Map<string, { marker: Marker; stop: MapStop; muted: boolean }>());

  const [popover, setPopover] = useState<PopoverState | null>(null);
  const [belowZoom, setBelowZoom] = useState(true);
  const [count, setCount] = useState(0);

  // Aktuelle Werte für den asynchronen Ladepfad.
  const stateRef = useRef({ stops: [] as MapStop[], activeIds, activeStops, connection, hovered: null as string | null });
  stateRef.current = { stops: stateRef.current.stops, activeIds, activeStops, connection, hovered: stateRef.current.hovered };
  // routeStops in einem Ref: draw() läuft asynchron nach dem Laden des Ausschnitts.
  routeStopsRef.current = routeStops;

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

    const { stops, activeIds: ids, activeStops: actives } = stateRef.current;
    // Verbindung offen: ihre Halte hervorgehoben, alles andere gedämpft.
    const { active, normal, muted } = partitionStops(
      stops,
      ids,
      Boolean(stateRef.current.connection),
      routeStopsRef.current,
    );
    const markers: Marker[] = [];

    const makeMarker = (stop: MapStop, muted: boolean) => {
      const marker: Marker = L.marker([stop.lat, stop.lon], {
        icon: dotIcon(L, muted, false, stop.mot),
        title: stop.name,
        alt: stop.name,
        keyboard: true,
        riseOnHover: true,
      });

      marker.on("mouseover", () => setHover(stop, marker, muted));
      marker.on("focus", () => setHover(stop, marker, muted));
      marker.on("mouseout", () => clearHover(marker, muted, stop));
      marker.on("blur", () => clearHover(marker, muted, stop));
      // Klick: Leaflet reicht das DOM-Event mit; Container-Punkt daraus ableiten.
      marker.on("click", (event) => {
        const point = event.containerPoint ?? map.latLngToContainerPoint(event.latlng);
        setPopover({ stop, x: point.x, y: point.y });
      });

      markerIndex.current.set(stop.id, { marker, stop, muted });
      return marker;
    };

    for (const stop of muted) markers.push(makeMarker(stop, true));
    for (const stop of normal) markers.push(makeMarker(stop, false));
    for (const stop of active) markers.push(makeMarker(stop, false));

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
        }).bindTooltip(stop.name, { permanent: true, direction: "top", offset: [0, -10], className: "stop-label" }),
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
  const setHover = (stop: MapStop, marker: Marker, muted: boolean) => {
    if (stateRef.current.hovered === stop.id) return;
    stateRef.current.hovered = stop.id;
    if (muted) marker.setIcon(dotIcon(LRef.current!, false, true, stop.mot));
    marker.setTooltipContent(stop.name);
    marker.openTooltip();
  };

  const clearHover = (marker: Marker, muted: boolean, stop?: MapStop) => {
    stateRef.current.hovered = null;
    if (muted) marker.setIcon(dotIcon(LRef.current!, true, false, stop?.mot));
    if (!labelsVisible()) marker.closeTooltip();
  };

  const labelsVisible = () => {
    const map = mapRef.current;
    return Boolean(map && (map.getZoom() >= LABEL_ZOOM || stateRef.current.activeIds.some(Boolean)));
  };

  /** Labels nur an voll sichtbaren Haltestellen. */
  /**
   * Labels folgen der Zoomstufe: über LABEL_ZOOM gebunden, darunter entfernt.
   * Wird nach jedem Zoom und nach dem Aufbau der Ebene aufgerufen.
   */
  const applyLabels = () => {
    const visible = labelsVisible();
    for (const { marker, stop, muted } of markerIndex.current.values()) {
      const hasTooltip = Boolean(marker.getTooltip());
      if (visible && !muted && !hasTooltip) {
        marker.bindTooltip(stop.name, {
          permanent: true,
          direction: "bottom",
          offset: [0, 6],
          className: "stop-label",
        });
      } else if (!visible && hasTooltip) {
        marker.unbindTooltip();
      }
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
      L.control.zoom({ position: "topright" }).addTo(map);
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
        L.polyline(path, { pane: "route", weight: 5, color: brand, opacity: 0.85, lineCap: "round" }).addTo(group);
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
    // Erst nach dem Paint fitten: im Frame davor hat die Karte noch keine Maße,
    // und fitBounds landet dann auf einem viel zu weiten Zoom.
    window.setTimeout(() => {
      map.invalidateSize();
      map.fitBounds(bounds, { padding: [20, 20], animate: false });
      // Sehr lange Verbindungen würden sonst unter die Haltestellen-Schwelle
      // zoomen; dann bleibt die Karte ohne Kontext. Lieber enger fitten.
      const fitted = map.getZoom();
      if (fitted < ROUTE_MIN_ZOOM) map.setZoom(ROUTE_MIN_ZOOM, { animate: false });
      refresh();
    }, 200);
  }, [connection]);

  // Auswahl oder Route geändert: neu zeichnen, ohne neu zu laden.
  // routeStops muss mit in der Liste stehen, sonst zeichnet draw() mit dem
  // alten Ref, wenn nur die Verbindung wechselt.
  useEffect(() => {
    draw();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeIds, activeStops, connection, routeStops]);

  return (
    <div className={cn("absolute inset-0", className)}>
      <div ref={containerRef} className="absolute inset-0" aria-label="Karte" role="application" />
      <p className="pointer-events-none absolute bottom-2 left-3 z-10 text-[11px] text-[var(--ink-muted)]">
        {belowZoom ? "Näher zoomen für Haltestellen" : `${count} Haltestellen im Ausschnitt`}
      </p>
      {popover && (
        <div className="absolute z-30 -translate-x-1/2 -translate-y-full pb-2" style={{ left: popover.x, top: popover.y }}>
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
