import type { NextConfig } from "next";

/*
  Dev braucht `unsafe-eval` (Next/Webpack evaluiert Module) und WebSockets
  (HMR). Beides gehoert nicht in die Produktion — dort ist die CSP eng.
*/
const isDev = process.env.NODE_ENV !== "production";

/*
  Hosts, die MapLibre tatsaechlich abruft. Alle laufen ueber fetch/XHR und
  fallen damit unter `connect-src`, nicht unter `img-src`:
  - protomaps.github.io     Glyphen und Sprite der Basemap-Vorlage
  - server.arcgisonline.com Satellit-Luftbilder
  - s3.amazonaws.com        Hoehendaten (Terrarium) fuer den Topo-Stil
  Die Vektorkacheln selbst stehen NICHT hier: sie liegen als PMTiles-Archiv
  unter `/tiles/` im eigenen Ursprung (`pmtiles://` ueber fetch).
  Ohne diese Eintraege blockiert der Browser Sprites und Glyphen; die Karte
  bleibt dann still ohne Icons/Beschriftung (gemessen 28.11.).
*/
const MAP_ASSET_HOSTS = [
  "https://protomaps.github.io",
  "https://server.arcgisonline.com",
  "https://s3.amazonaws.com",
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  compress: true,

  /*
    Dev-Server: Playwright oeffnet die App unter `127.0.0.1:3200`, waehrend
    Next seine Dev-Ressourcen (`/_next/hmr`, Chunks) als eigenen Ursprung
    ansieht. Seit Next 16 sind fremde Ursprünge dafuer gesperrt — der Browser
    verweigert die Skripte, die Seite hydratisiert nie, und jeder Test laeuft
    in den Timeout (gemessen 29.12.: 114 von 210). Gilt nur fuer den
    Dev-Server; im Build und in der Produktion ist die Liste ohne Wirkung.
  */
  allowedDevOrigins: ["127.0.0.1", "localhost"],

  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "geolocation=(self), camera=(), microphone=(), payment=()",
          },
          {
            key: "Content-Security-Policy",
            value: [
              "default-src 'self'",
              // 'unsafe-inline' nötig für Theme-Boot-Script und MapLibre-WebGL-Worker.
              // 'unsafe-eval' nur im Dev: Next/Webpack evaluiert dort Module;
              // ohne den Wert hydratisiert die App im Dev-Server nicht.
              // Mittelfristig durch Nonces ersetzen.
              `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
              "style-src 'self' 'unsafe-inline'",
              "img-src 'self' data: https: blob:",
              [
                "connect-src 'self'",
                "https://efa.sta.bz.it",
                "https://ticketing.services.sta.mobi",
                ...MAP_ASSET_HOSTS,
                // HMR-WebSocket des Dev-Servers.
                ...(isDev ? ["ws:"] : []),
              ].join(" "),
              "font-src 'self'",
              "worker-src 'self' blob:",
              "frame-ancestors 'none'",
            ].join("; "),
          },
        ],
      },
      {
        /*
          Die Kacheln sind unveraenderlich: der Dateiname bleibt gleich, aber
          sein Inhalt ist pro Deployment fest. Ohne diesen Eintrag liefert
          Vercel `max-age=0, must-revalidate` — und weil der PMTiles-Client
          jede Kachel als Range-Request holt (ein paar Bytes Verzeichnis,
          dann das Paket), waere das pro Kachel eine Rueckfrage statt eines
          Treffers im CDN.
        */
        source: "/tiles/:pfad*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
        ],
      },
      {
        /*
          Internes Dashboard: nicht indexieren, nicht cachen. Der Schutz ist
          bewusst nur „nirgends verlinkt“ — die Zahlen sind aggregiert und ohne
          Personenbezug (siehe ADR 0011).
        */
        source: "/analytics",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "Cache-Control", value: "private, no-store, max-age=0" },
        ],
      },
      {
        source: "/analytics/:path*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "Cache-Control", value: "private, no-store, max-age=0" },
        ],
      },
    ];
  },
};

export default nextConfig;
