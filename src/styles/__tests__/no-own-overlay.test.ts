import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

/**
 * Wie `no-raw-colors.test.ts`, nur für die Maske: es gibt genau EINE Stelle,
 * an der ein Dialog aufgeht (`components/ui/Overlay`). Vorher baute jedes
 * Blatt seine Fläche selbst — mit eigenem `fixed inset-0`, eigener Abdunklung
 * und eigenem `z`-Wert, was zu drei Sheets mit Scrim und drei ohne führte.
 *
 * Geprüft wird auf `fixed inset-0` in Komponenten (nicht in Tests). Erlaubt
 * sind nur das Overlay selbst und die Vollflächen der App (`AppShell`, die
 * Seite ohne Karte, und die Landing).
 */
const ERLAUBT = [
  "ui/Overlay.tsx",
  "shell/AppShell.tsx",
];

function dateien(verzeichnis: string): string[] {
  const out: string[] = [];
  for (const eintrag of readdirSync(verzeichnis)) {
    const pfad = join(verzeichnis, eintrag);
    if (statSync(pfad).isDirectory()) {
      // Tests prüfen Verhalten, sie bauen keine echten Masken.
      if (eintrag === "__tests__") continue;
      out.push(...dateien(pfad));
    } else if (eintrag.endsWith(".tsx")) {
      out.push(pfad);
    }
  }
  return out;
}

describe("Design-Wächter", () => {
  it("baut keine Maske ausserhalb von Overlay", () => {
    const root = join(__dirname, "..", "..", "components");
    const verstoesse = dateien(root)
      .filter((file) => !ERLAUBT.some((name) => file.endsWith(name)))
      .filter((file) => /\bfixed inset-0\b/.test(readFileSync(file, "utf8")));

    // `fixed inset-0` heisst: diese Komponente legt sich über die ganze Seite.
    // Dafür gibt es Overlay — mit Scrim-Token, Escape-Behandlung und
    // Scroll-Sperre an einer Stelle.
    expect(verstoesse).toEqual([]);
  });

  it("keine eigene Abdunklung in Komponenten", () => {
    const root = join(__dirname, "..", "..", "components");
    const verstoesse = dateien(root)
      .filter((file) => !file.endsWith("ui/Overlay.tsx"))
      .filter((file) => /\bbg-black\/((?:1[0-9]|[2-9][0-9]|100)(?:\D|$))/.test(readFileSync(file, "utf8")));

    // Abdunklung kommt aus `--scrim`, nicht aus einer festen schwarzen Fläche:
    // im Hellmodus war `bg-black/30` zu hart, im Dunkelmodus zu schwach.
    // Ausgenommen sind leichte Hover-Tints (`bg-black/5`) — die sind keine Maske.
    expect(verstoesse).toEqual([]);
  });
});
