import type { NextConfig } from "next";

/**
 * `sourcemaps` ist keine Auslieferungseinstellung, sondern ein Messschalter:
 * `NEXT_DEBUG_SOURCEMAPS=1 npm run build` erzeugt .map-Dateien, damit
 * DevTools/Breakpoints im gebauten Bundle lesbare Namen zeigen (benutzt am
 * 29.10. fuer die Kameramessung in MapViewLibre). Ohne die Variable bleibt
 * der Build wie bisher.
 */
const nextConfig: NextConfig = {
  productionBrowserSourceMaps: process.env.NEXT_DEBUG_SOURCEMAPS === "1",
};

export default nextConfig;
