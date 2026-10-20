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

const MIN_RADIUS_M = 1500;
const MAX_RADIUS_M = 25_000;
/** Sicherheitszuschlag auf die halbe Diagonale des Ausschnitts. */
const RADIUS_MARGIN = 1.25;
/** Der Vorlauf lädt 1,5× Bildschirm, damit ein Pan ohne neue Anfrage trifft. */
export const PREFETCH_FACTOR = 1.5;

function metersPerDegreeLat(): number {
  return 111_320;
}

/**
 * EFA kennt nur Mittelpunkt + Radius. Der Radius muss die halbe Diagonale des
 * Ausschnitts abdecken (nicht nur die Höhe), sonst fehlen die Ecken; winzige
 * Ausschnitte bekommen einen Mindestradius, riesige einen Deckel, damit EFA
 * überhaupt antwortet.
 */
export function radiusForBounds(bounds: Bounds): number {
  const latMid = (bounds.minLat + bounds.maxLat) / 2;
  const latM = Math.abs(bounds.maxLat - bounds.minLat) * metersPerDegreeLat();
  const lonM =
    Math.abs(bounds.maxLon - bounds.minLon) *
    metersPerDegreeLat() *
    Math.cos((latMid * Math.PI) / 180);
  const halfDiagonal = Math.hypot(latM, lonM) / 2;
  return Math.round(
    Math.min(MAX_RADIUS_M, Math.max(MIN_RADIUS_M, halfDiagonal * RADIUS_MARGIN)),
  );
}

/** Ausschnitt um den Mittelpunkt vergrößern, begrenzt auf gültige Koordinaten. */
export function padBounds(bounds: Bounds, factor: number): Bounds {
  const latMid = (bounds.minLat + bounds.maxLat) / 2;
  const lonMid = (bounds.minLon + bounds.maxLon) / 2;
  const latHalf = ((bounds.maxLat - bounds.minLat) / 2) * factor;
  const lonHalf = ((bounds.maxLon - bounds.minLon) / 2) * factor;
  return {
    minLat: Math.max(-90, latMid - latHalf),
    maxLat: Math.min(90, latMid + latHalf),
    minLon: Math.max(-180, lonMid - lonHalf),
    maxLon: Math.min(180, lonMid + lonHalf),
  };
}

/** Quadratischer Ausschnitt um einen Punkt — passend zum Radius-Request. */
export function boundsAround(lat: number, lon: number, radiusM: number): Bounds {
  const latHalf = radiusM / metersPerDegreeLat();
  const lonHalf = latHalf / Math.cos((lat * Math.PI) / 180);
  return {
    minLat: lat - latHalf,
    maxLat: lat + latHalf,
    minLon: lon - lonHalf,
    maxLon: lon + lonHalf,
  };
}

/**
 * Haltestellen für den sichtbaren Ausschnitt. Geladen wird mit Vorlauf: der
 * Radius deckt 1,5× Bildschirm ab, damit beim Verschieben alles schon da ist.
 * Unter Zoom 12 wird nichts geladen.
 */
export async function loadStopsInBounds(bounds: Bounds, zoom: number): Promise<MapStop[]> {
  if (zoom < 12) return [];

  const padded = padBounds(bounds, PREFETCH_FACTOR);
  const lat = (padded.minLat + padded.maxLat) / 2;
  const lon = (padded.minLon + padded.maxLon) / 2;
  const radius = radiusForBounds(padded);

  const params = new URLSearchParams({
    lat: lat.toFixed(5),
    lon: lon.toFixed(5),
    radius: String(radius),
  });
  const response = await fetch(`/api/map-pins?${params.toString()}`);
  if (!response.ok) throw new Error(`Haltestellen nicht verfügbar (${response.status})`);
  const body = (await response.json()) as { pins: MapPin[] };

  return toMapStops(body.pins);
}

export function useMapStops(bounds: Bounds | null, zoom: number) {
  const rounded = bounds
    ? {
        minLat: Number(bounds.minLat.toFixed(4)),
        minLon: Number(bounds.minLon.toFixed(4)),
        maxLat: Number(bounds.maxLat.toFixed(4)),
        maxLon: Number(bounds.maxLon.toFixed(4)),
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
