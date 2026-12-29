/// <reference types="vite/client" />

/**
 * Typen für die Vite-Umgebung der Kartenstil-Vorschau.
 * `import.meta.env` steht nur dort zur Verfügung, nicht im Next.js-Build —
 * deshalb liegt die Referenz in einer eigenen Deklaration und nicht in der
 * tsconfig des Projekts.
 *
 * Seit die Kacheln aus dem eigenen PMTiles-Archiv kommen
 * (`public/tiles/alps.pmtiles`), gibt es hier keinen Karten-Key mehr: die
 * Vorschau braucht genauso wenig Zugangsdaten wie die App.
 */
interface ImportMetaEnv {
  readonly [key: string]: string | undefined;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
