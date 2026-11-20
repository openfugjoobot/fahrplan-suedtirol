import type * as ml from "maplibre-gl";

declare global {
  interface Window {
    __map?: ml.Map;
    __cam?: { center: [number, number]; zoom: number; bearing: number };
    __stops?: unknown;
    __hit?: unknown;
  }
}

export {};
