import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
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
const dateien = ["src/app/[locale]/manifest.webmanifest/route.ts"];

describe("PWA-Manifest", () => {
  /*
    Es darf nur EIN Manifest geben. Next bevorzugt `src/app/manifest.ts`
    gegenueber `metadata.manifest` im Layout — die Wurzeldatei hat deshalb
    jede Sprachfassung ueberschrieben und `start_url: /de/landing`
    durchgesetzt (gemessen 12.11.: im HTML von `/de/fahrplan` stand
    `/manifest.webmanifest`). Wer sie wieder anlegt, bricht die Installation
    in der Auskunft, ohne dass ein Test sonst etwas merkt.
  */
  it("hat keine Wurzel-Manifestdatei, die die Sprachfassung ueberschreibt", () => {
    for (const datei of ["src/app/manifest.ts", "src/app/manifest.json"]) {
      expect(existsSync(join(process.cwd(), datei)), datei).toBe(false);
    }
  });

  it("verlinkt das Manifest im Layout je Sprache", () => {
    const layout = readFileSync(join(process.cwd(), "src/app/[locale]/layout.tsx"), "utf8");
    expect(layout).toContain("manifest: `/${locale}/manifest.webmanifest`");
  });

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

    it(`${datei}: start_url zeigt auf die Auskunft dieser Sprache`, () => {
      /*
        Die installierte App oeffnet die Fahrplanauskunft, nicht die Landing
        Page. Das Segment kommt aus `appPath()` — deshalb wird der Aufruf
        geprueft, nicht ein festes Wort.
      */
      expect(quelltext).toMatch(/start_url:\s*`\/\$\{appPath\(sprache\)\}`/);
    });

    it(`${datei}: start_url ohne Query-Parameter`, () => {
      // Mit `?source=pwa` bot Chrome nur noch „Verknuepfung erstellen" an.
      const treffer = /start_url:\s*([^,\n]+)/.exec(quelltext);
      expect(treffer).not.toBeNull();
      expect(treffer![1]).not.toContain("?");
    });

    it(`${datei}: scope deckt alle Sprachen ab`, () => {
      /*
        Ohne `scope` gilt der Ordner der start_url (`/de/`, `/it/`, `/en/`).
        Der Sprachwechsel in der installierten App lag dann ausserhalb und
        oeffnete einen Browser-Tab mit Web-Leiste (gemeldet 13.12.).
      */
      expect(quelltext).toMatch(/scope:\s*"\/"/);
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
