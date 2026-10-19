"use client";

import { useQuery } from "@tanstack/react-query";
import type { MapPin } from "@/domain/mapPin";
import { toMapStops, type MapStop } from "./toMapStops";

export interface Bounds {
  minLat: number;
  minLon: number;
  maxLat: number;
  maxLon: number;
}

/**
 * Haltestellen für den sichtbaren Ausschnitt. EFA bekommt einen Mittelpunkt
 * und einen Radius; das Ergebnis wird auf den Kartenausschnitt beschnitten.
 * Unter Zoom 12 wird nichts geladen.
 */
export async function loadStopsInBounds(bounds: Bounds, zoom: number): Promise<MapStop[]> {
  if (zoom < 12) return [];

  const lat = (bounds.minLat + bounds.maxLat) / 2;
  const lon = (bounds.minLon + bounds.maxLon) / 2;
  const latSpanM = (bounds.maxLat - bounds.minLat) * 111_320;
  const lonSpanM = (bounds.maxLon - bounds.minLon) * 111_320 * Math.cos((lat * Math.PI) / 180);
  // EFA arbeitet mit einem Umkreis: der muss das ganze Fenster abdecken,
  // also halbe Höhe und halbe Breite einzeln prüfen, nicht die Diagonale.
  const halfHeight = latSpanM / 2;
  const halfWidth = lonSpanM / 2;
  const radius = Math.min(10_000, Math.max(500, Math.round(Math.hypot(halfWidth, halfHeight) * 1.1)));

  const params = new URLSearchParams({ lat: lat.toFixed(5), lon: lon.toFixed(5), radius: String(radius) });
  const response = await fetch(`/api/map-pins?${params.toString()}`);
  if (!response.ok) throw new Error(`Haltestellen nicht verfügbar (${response.status})`);
  const body = (await response.json()) as { pins: MapPin[] };

  // Kein zusätzlicher Ausschnittsfilter: EFA hat bereits nach Radius gefiltert,
  // und ein zweiter, engerer Filter verschluckt Grenzfälle an den Rändern.
  return toMapStops(body.pins);
}

export function useMapStops(bounds: Bounds | null, zoom: number) {
  const rounded = bounds
    ? {
        minLat: Number(bounds.minLat.toFixed(3)),
        minLon: Number(bounds.minLon.toFixed(3)),
        maxLat: Number(bounds.maxLat.toFixed(3)),
        maxLon: Number(bounds.maxLon.toFixed(3)),
      }
    : null;

  return useQuery({
    queryKey: ["map-stops", rounded, zoom >= 15 ? "detail" : "overview"],
    queryFn: () => loadStopsInBounds(bounds as Bounds, zoom),
    enabled: Boolean(bounds) && zoom >= 12,
    staleTime: 30 * 60_000,
    refetchOnWindowFocus: false,
  });
}
