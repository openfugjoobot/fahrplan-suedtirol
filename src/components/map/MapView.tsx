"use client";

import { useEffect, useRef } from "react";
import type { Layer as LeafletLayer, LayerGroup, Map as LeafletMap } from "leaflet";
import type { Connection } from "@/domain/connection";
import type { MapPin } from "@/domain/mapPin";
import type { Stop } from "@/domain/stop";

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
  stops?: Stop[];
  connection?: Connection | null;
  pins?: MapPin[];
  onPickPin?: (pin: MapPin) => void;
  layer?: Layer;
  className?: string;
}

/** Leaflet map with the shipped layer set; loaded client-side only. */
export function MapView({ stops = [], connection = null, pins = [], onPickPin, layer = "standard", className }: MapViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapRef | null>(null);
  const LRef = useRef<typeof import("leaflet") | null>(null);
  const tileRef = useRef<LayerRef | null>(null);
  const markerLayer = useRef<LayerGroup | null>(null);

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
    const bounds = L.latLngBounds([]);

    for (const stop of stops) {
      if (!stop.coords) continue;
      const [lon, lat] = stop.coords.split(",").map(Number);
      if (!Number.isFinite(lon) || !Number.isFinite(lat)) continue;
      L.circleMarker([lat, lon], { radius: 7, color: "var(--brand)", fillColor: "var(--surface)", fillOpacity: 1, weight: 3 })
        .bindTooltip(stop.name)
        .addTo(group);
      bounds.extend([lat, lon]);
    }

    for (const pin of pins) {
      const [lon, lat] = pin.coords.split(",").map(Number);
      if (!Number.isFinite(lon) || !Number.isFinite(lat)) continue;
      L.circleMarker([lat, lon], { radius: 5, color: "var(--brand-strong)", fillColor: "var(--surface)", fillOpacity: 1, weight: 2 })
        .bindTooltip(`${pin.place}, ${pin.name}`)
        .on("click", () => onPickPin?.(pin))
        .addTo(group);
    }

    if (connection) {
      for (const leg of connection.legs) {
        const path = parsePath(leg.path);
        if (path.length > 1) {
          L.polyline(path, { weight: 5, color: "var(--brand)", opacity: 0.9 }).addTo(group);
          path.forEach((point) => bounds.extend(point));
        }
      }
    }

    if (bounds.isValid()) map.fitBounds(bounds, { padding: [60, 60], maxZoom: 14 });
  }, [stops, pins, connection, onPickPin]);

  return <div ref={containerRef} className={className ?? "absolute inset-0"} aria-label="Karte" role="application" />;
}
