import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Installationskriterien des Manifests.
 *
 * Chrome bietet „App installieren" nur an, wenn unter anderem ein PNG in
 * 192x192 und eins in 512x512 im Manifest stehen — fehlt eines, zeigt es
 * stillschweigend nur „Verknuepfung erstellen" (gemeldet 12.11.; die 192er
 * lagen im `public/`, standen aber nicht im Manifest).
 *
 * Geprueft wird der Quelltext der beiden Manifest-Quellen: das JSON entsteht
 * erst zur Laufzeit, und ein Rendern ueber die Route zoege den halben
 * Next-Stack in den Test.
 */
const dateien = [
  "src/app/[locale]/manifest.webmanifest/route.ts",
  "src/app/manifest.ts",
];

describe("PWA-Manifest", () => {
  for (const datei of dateien) {
    const quelltext = readFileSync(join(process.cwd(), datei), "utf8");

    it(`${datei}: nennt ein PNG in 192x192`, () => {
      expect(quelltext).toMatch(/sizes:\s*"192x192"[\s\S]*?type:\s*"image\/png"/);
    });

    it(`${datei}: nennt ein PNG in 512x512`, () => {
      expect(quelltext).toMatch(/sizes:\s*"512x512"[\s\S]*?type:\s*"image\/png"/);
    });

    it(`${datei}: hat ein maskable-Icon`, () => {
      expect(quelltext).toContain('purpose: "maskable"');
    });

    it(`${datei}: startet im Standalone-Fenster`, () => {
      expect(quelltext).toContain('display: "standalone"');
    });

    it(`${datei}: setzt den Scope explizit`, () => {
      // Ohne `scope` gilt der Ordner des Manifests — und eine `start_url` in
      // einem Unterpfad sperrte dann die Installation.
      expect(quelltext).toContain('scope: "/"');
    });

    it(`${datei}: start_url zeigt nicht auf die Sprachwurzel (Umleitung)`, () => {
      /*
        `/de` ist ein 307 auf `/de/landing`. Chrome lehnt eine `start_url` ab,
        die umleitet — dann bietet es nur „Verknuepfung erstellen" an
        (gemessen 12.11.). Die Start-URL muss eine Seite sein, die direkt 200
        liefert: `/<locale>/fahrplan`.
      */
      expect(quelltext).not.toMatch(/start_url:\s*[`"]\/(de|en|it)[`"]/);
    });

    it(`${datei}: start_url liegt im Scope`, () => {
      // Die Locale-Route baut die URL aus `appPath(...)`, die Wurzel nennt sie
      // direkt — beide muessen auf die Auskunft zeigen, nie auf `/<locale>`.
      const auskunft = /(fahrplan|orari|timetable|appPath\()/;
      expect(quelltext).toMatch(new RegExp(`start_url:[^\\n]*${auskunft.source}`));
      expect(quelltext).toContain('scope: "/"');
    });

    it(`${datei}: start_url ohne Query-Parameter`, () => {
      // Mit `?source=pwa` bot Chrome nur noch „Verknuepfung erstellen" an.
      const treffer = /start_url:\s*([^,\n]+)/.exec(quelltext);
      expect(treffer).not.toBeNull();
      expect(treffer![1]).not.toContain("?");
    });
  }

  it("verweist auf vorhandene Icon-Dateien", () => {
    for (const datei of dateien) {
      const quelltext = readFileSync(join(process.cwd(), datei), "utf8");
      for (const pfad of quelltext.match(/\/icon-[a-z0-9-]+\.(png|svg)/g) ?? []) {
        expect(() => readFileSync(join(process.cwd(), "public", pfad)), pfad).not.toThrow();
      }
    }
  });
});
