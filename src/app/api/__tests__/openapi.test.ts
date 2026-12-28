import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

/*
  Wächter für den API-Vertrag.

  `contracts/openapi.yaml` ist die Beschreibung, gegen die Android und iOS
  bauen. Eine neue Route ohne Eintrag wäre dort unsichtbar — dasselbe Problem
  wie eine Route ohne `withStats` (siehe instrumentation.test.ts), nur eine
  Ebene höher. Next nimmt Routen aus dem Dateisystem, es gibt also keinen
  zentralen Einhängepunkt, den der Compiler sieht.

  Bewusst Textvergleich statt YAML-Parser: die Datei ist von Hand geschrieben
  und flach gegliedert (Pfade mit zwei Leerzeichen Einrückung), und ein Parser
  wäre eine zusätzliche Abhängigkeit nur für diesen Test.
*/

const API_ROOT = join(__dirname, "../../../app/api");
const SPEC = join(__dirname, "../../../../contracts/openapi.yaml");

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

/** `/api/stops/[id]/platforms/route.ts` → `/api/stops/{id}/platforms` */
function routeToPath(file: string): string {
  const ohneRoot = relative(API_ROOT, file).replace(/\/?route\.ts$/, "");
  const pfad = `/api/${ohneRoot}`.replace(/\/$/, "");
  return pfad.replace(/\[([^\]]+)\]/g, "{$1}");
}

const routes = walk(API_ROOT)
  .filter((file) => file.endsWith("/route.ts") || file.endsWith("route.ts"))
  .filter((file) => !file.includes("__tests__"))
  .map(routeToPath);

const spec = readFileSync(SPEC, "utf8");
const specPfade = [...spec.matchAll(/^ {2}(\/api\/\S+):$/gm)].map((treffer) => treffer[1]);

describe("API-Vertrag", () => {
  it("findet Routen und Pfade", () => {
    expect(routes.length).toBeGreaterThan(10);
    expect(specPfade.length).toBeGreaterThan(10);
  });

  it("beschreibt jede Route", () => {
    const fehlend = routes.filter((route) => !specPfade.includes(route));
    expect(fehlend).toEqual([]);
  });

  it("beschreibt keine Route, die es nicht gibt", () => {
    const ueberzaehlig = specPfade.filter((pfad) => !routes.includes(pfad));
    expect(ueberzaehlig).toEqual([]);
  });

  it("gibt jedem Pfad mindestens eine Operation", () => {
    /*
      Ein Pfad ohne `get:`/`post:`/… ist ein Platzhalter und für einen Client
      wertlos. Geprueft wird blockweise: vom Pfad bis zum naechsten Pfad.
    */
    const bloecke = spec.split(/^(?= {2}\/api\/)/m).filter((b) => b.startsWith("  /api/"));
    const ohneOperation = bloecke
      .filter((block) => !/^ {4}(get|post|patch|delete):$/m.test(block))
      .map((block) => block.split("\n")[0]?.trim());
    expect(ohneOperation).toEqual([]);
  });
});
