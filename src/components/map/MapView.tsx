"use client";

import { useEffect, useRef, useState } from "react";
import type { Layer as LeafletLayer, LayerGroup, Map as LeafletMap } from "leaflet";
import type { Connection } from "@/domain/connection";
import { partitionStops } from "./partitionStops";
import { toMapStops, type MapStop } from "./toMapStops";
import { StopPopover } from "./StopPopover";
import { loadStopsInBounds, type Bounds } from "./useMapStops";
import { cn } from "@/lib/cn";

type Layer = "standard" | "satellite" | "topographic" | "contrast";

const LAYERS: Record<Layer, { label: string; url: string; attribution: string }> = {
  standard: {
    label: "Standard",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}",
    attribution: "&copy; Esri &copy; OpenStreetMap",
  },
  satellite: {
    label: "Satellit",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    attribution: "&copy; Esri &copy; Maxar",
  },
  topographic: {
    label: "Topografisch",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}",
    attribution: "&copy; Esri &copy; OpenStreetMap",
  },
  contrast: {
    label: "Kontrast",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}",
    attribution: "&copy; Esri &copy; OpenStreetMap",
  },
};

const STOPS_ZOOM = 12;
const LABEL_ZOOM = 15;
const PAN_DEBOUNCE_MS = 250;

/** SVG in Leaflet versteht keine CSS-Variablen — Tokens einmal auflösen. */
function token(name: string): string {
  if (typeof window === "undefined") return "";
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

function parsePath(path?: string): Array<[number, number]> {
  if (!path) return [];
  return path
    .split(/\s+/)
    .map((pair) => pair.split(","))
    .filter((pair) => pair.length === 2)
    .map(([lon, lat]) => [Number(lat), Number(lon)] as [number, number])
    .filter(([lat, lon]) => Number.isFinite(lat) && Number.isFinite(lon));
}

type MapRef = LeafletMap;
type LayerRef = LeafletLayer & { bringToBack?: () => void };

interface MapViewProps {
  /** Start, Ziel und Umstiege: bleiben voll sichtbar. */
  activeStops: MapStop[];
  connection?: Connection | null;
  layer?: Layer;
  /** Start-/Ziel-ID aus der Suchkarte: ihre Haltestelle ist aktiv. */
  activeIds?: Array<string | null | undefined>;
  onSetStop?: (kind: "start" | "target", stop: MapStop) => void;
  className?: string;
}

interface PopoverState {
  stop: MapStop;
  x: number;
  y: number;
}

/**
 * Leaflet mit Haltestellen-Ebene: laden nach Ausschnitt, clustern, ab Zoom 15
 * beschriften, nicht aktive Haltestellen ausgrauen, Hover/Fokus-Popover.
 */
export function MapView({
  activeStops,
  connection = null,
  layer = "standard",
  activeIds = [],
  onSetStop,
  className,
}: MapViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapRef | null>(null);
  const LRef = useRef<typeof import("leaflet") | null>(null);
  const tileRef = useRef<LayerRef | null>(null);
  const markerLayer = useRef<LayerGroup | null>(null);
  const [zoom, setZoom] = useState(11);
  const [stops, setStops] = useState<MapStop[]>([]);
  const [popover, setPopover] = useState<PopoverState | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const L = (await import("leaflet")).default;
      await import("leaflet/dist/leaflet.css");
      if (cancelled || !containerRef.current || mapRef.current) return;
      LRef.current = L;
      const map = L.map(containerRef.current, { zoomControl: false, center: [46.62, 11.35], zoom: 11 });
      tileRef.current = L.tileLayer(LAYERS.standard.url, { attribution: LAYERS.standard.attribution, maxZoom: 16 }).addTo(map);
      L.control.zoom({ position: "topright" }).addTo(map);
      markerLayer.current = L.layerGroup().addTo(map);
      mapRef.current = map;

      let timer: number | undefined;
      const refresh = () => {
        window.clearTimeout(timer);
        timer = window.setTimeout(async () => {
          const z = map.getZoom();
          setZoom(z);
          if (z < STOPS_ZOOM) {
            setStops([]);
            return;
          }
          const b = map.getBounds();
          const bounds: Bounds = {
            minLat: b.getSouth(),
            minLon: b.getWest(),
            maxLat: b.getNorth(),
            maxLon: b.getEast(),
          };
          try {
            setStops(await loadStopsInBounds(bounds, z));
          } catch {
            setStops([]);
          }
        }, PAN_DEBOUNCE_MS);
      };

      map.on("moveend", refresh);
      map.on("zoomend", refresh);
      map.whenReady(refresh);
      map.invalidateSize();
    })();
    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
    };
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

  useEffect(() => {
    const L = LRef.current;
    const group = markerLayer.current;
    const map = mapRef.current;
    if (!L || !group || !map) return;
    group.clearLayers();

    const brand = token("--brand");
    const line = token("--line");
    const surface = token("--surface");
    const dimOthers = activeIds.some(Boolean);
    const { active, dimmed } = partitionStops(stops, activeIds);
    const showLabels = map.getZoom() >= LABEL_ZOOM || dimOthers;

    const addStop = (stop: MapStop, muted: boolean) => {
      if (muted && stop.id === hovered) return; // wird gleich hervorgehoben gezeichnet
      L.circleMarker([stop.lat, stop.lon], {
        radius: muted ? 3.5 : 6,
        color: muted ? line : brand,
        fillColor: muted ? line : surface,
        fillOpacity: 1,
        weight: muted ? 1.5 : 3,
        opacity: muted ? 0.6 : 1,
      })
        .on("mouseover", () => setHovered(stop.id))
        .on("mouseout", () => setHovered((current) => (current === stop.id ? null : current)))
        .on("click", (event) => {
          const point = map.latLngToContainerPoint(event.latlng);
          setPopover({ stop, x: point.x, y: point.y });
        })
        .bindTooltip(showLabels && !muted ? stop.name : "", { direction: "right", offset: [8, 0], className: "stop-label" })
        .addTo(group);
    };

    dimmed.forEach((stop) => addStop(stop, true));
    active.forEach((stop) => addStop(stop, false));

    for (const stop of activeStops) {
      L.circleMarker([stop.lat, stop.lon], { radius: 8, color: brand, fillColor: brand, fillOpacity: 1, weight: 3 })
        .bindTooltip(stop.name, { permanent: true, direction: "top", offset: [0, -10], className: "stop-label" })
        .addTo(group);
    }

    if (connection) {
      for (const leg of connection.legs) {
        const path = parsePath(leg.path);
        if (path.length > 1) L.polyline(path, { weight: 5, color: brand, opacity: 0.9 }).addTo(group);
      }
    }
  }, [stops, activeIds, activeStops, connection, hovered]);

  return (
    <div className={cn("absolute inset-0", className)}>
      <div ref={containerRef} className="absolute inset-0" aria-label="Karte" role="application" />
      {popover && (
        <div
          className="absolute z-30 -translate-x-1/2 -translate-y-full pb-2"
          style={{ left: popover.x, top: popover.y }}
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
      {zoom < STOPS_ZOOM && (
        <p className="absolute bottom-6 left-6 z-10 rounded-[var(--radius-pill)] bg-[var(--surface)] px-3 py-1.5 text-[12px] text-[var(--ink-muted)] shadow">
          Näher zoomen, um Haltestellen zu sehen
        </p>
      )}
    </div>
  );
}
