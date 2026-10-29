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

/**
 * Der Karten-Key hat in .env.local nur das `NEXT_PUBLIC_`-Praefix. Vite liest
 * aber standardmaessig nur `VITE_*` aus der Umgebung — ohne diesen Eintrag
 * bekommt der Stil in der Vorschau gar keinen Key und die Kacheln scheitern.
 * `define` in `vite.preview.config.ts` ueberbrueckt das, ohne den Key zu
 * verdoppeln oder .env.local um einen zweiten Namen zu erweitern.
 */
interface ImportMetaEnv {
  readonly NEXT_PUBLIC_PROTOMAPS_API_KEY?: string;
}
