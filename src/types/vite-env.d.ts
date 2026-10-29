/// <reference types="vite/client" />

/**
 * Typen für die Vite-Umgebung der Kartenstil-Vorschau.
 *
 * `import.meta.env` steht nur dort zur Verfügung, nicht im Next.js-Build —
 * deshalb liegt die Referenz in einer eigenen Deklaration und nicht in der
 * tsconfig des Projekts.
 */
interface ImportMetaEnv {
  readonly VITE_PROTOMAPS_API_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
