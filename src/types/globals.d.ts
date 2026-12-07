import type * as ml from "maplibre-gl";

declare global {
  interface Window {
    __map?: ml.Map;
    __cam?: { lat: number; lon: number; zoom: number };
    __stops?: unknown;
    __hit?: unknown;
  }
}

export {};
