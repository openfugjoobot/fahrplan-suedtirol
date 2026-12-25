import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ROUTE_LABELS } from "../routes";
import { counterId } from "../types";

/*
  Wächter: eine neue API-Route ohne `withStats` würde stillschweigend nicht
  gezählt. Deshalb prüft der Test den Quelltext aller Routen — nicht weil das
  schöner ist als ein Typ, sondern weil Next die Routen aus dem Dateisystem
  nimmt und es keinen zentralen Einhängepunkt gibt, den der Compiler sieht.
*/

const API_ROOT = join(__dirname, "../../../app/api");

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

const routes = walk(API_ROOT)
  .filter((file) => file.endsWith("/route.ts"))
  .filter((file) => !file.includes("__tests__"))
  // Healthchecks laufen im 30-s-Takt und würden die Zahlen verwässern.
  .filter((file) => !file.endsWith(`${join("api", "health", "route.ts")}`));

describe("Statistik-Wächter", () => {
  it("findet überhaupt Routen", () => {
    expect(routes.length).toBeGreaterThan(5);
  });

  it("umschließt jede API-Route mit withStats", () => {
    const offenders = routes.filter(
      (file) => !readFileSync(file, "utf8").includes("withStats("),
    );
    expect(offenders).toEqual([]);
  });

  it("gibt jeder Route einen Anzeigenamen", () => {
    const missing: string[] = [];
    for (const file of routes) {
      const content = readFileSync(file, "utf8");
      for (const match of content.matchAll(/withStats\("([^"]+)"/g)) {
        const route = match[1];
        if (route && !(route in ROUTE_LABELS)) missing.push(`${route} (${file})`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("akzeptiert jeden Routennamen als Zählerschlüssel", () => {
    /*
      Der Schlüssel wird gegen ein Zeichenmuster geprüft (kein Freitext im
      Store). Ein Routenname mit einem neuen Sonderzeichen würde sonst still
      nicht gezählt.
    */
    const rejected: string[] = [];
    for (const file of routes) {
      const content = readFileSync(file, "utf8");
      for (const match of content.matchAll(/withStats\("([^"]+)"/g)) {
        const route = match[1];
        if (route && counterId("api", route) === null) rejected.push(route);
      }
    }
    expect(rejected).toEqual([]);
  });
});
