import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";

/**
 * Die eingestellte Schriftgroesse (`data-text-size` am <html>) skaliert nur,
 * was in rem steht. Ein px-Wert bleibt stehen.
 *
 * Diese Flaechen standen in px und folgten der Einstellung nicht (Review
 * 14.12.): die 404-Seite (rendert im Browser, kein Tailwind-Bundle), das
 * Haltestellen-Popup auf der Karte und spaeter grosse Teile der Landing Page
 * und der App (Review 20.12.).
 */
const css = readFileSync(join(__dirname, "../../app/globals.css"), "utf8");
const popupCss = readFileSync(join(__dirname, "../../styles/maplibre-popup.css"), "utf8");

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

function erwarteRem(selektor: string) {
  const block = new RegExp(`\\.${selektor}\\s*\\{([^}]*)\\}`).exec(css);
  expect(block, `${selektor} fehlt in globals.css`).not.toBeNull();
  const font = /font-size:\s*([^;]+);/.exec(block![1]);
  expect(font, `${selektor} ohne font-size`).not.toBeNull();
  expect(font![1].trim(), `${selektor} in px`).not.toMatch(/\d+px/);
}

describe("skalierbare Schrift", () => {
  test("die 404-Seite nutzt rem statt px", () => {
    for (const selektor of [
      "fp-notfound__code",
      "fp-notfound__title",
      "fp-notfound__text",
      "fp-notfound__action",
    ]) {
      erwarteRem(selektor);
    }
  });

  test("das Haltestellen-Popup nutzt rem statt px", () => {
    erwarteRem("stop-popup__title");
    erwarteRem("stop-popup__place");
  });

  test("keine px-Schriftgroessen in den globalen Stylesheets", () => {
    for (const [name, inhalt] of [["globals.css", css], ["maplibre-popup.css", popupCss]]) {
      const treffer = inhalt.match(/font-size:\s*[^;]*\d+(?:\.\d+)?px/g) ?? [];
      expect(treffer, `${name} hat px-Schriftgroessen`).toEqual([]);
    }
  });

  test("keine px-Textgroessen in Komponenten", () => {
    const root = join(__dirname, "../..");
    /*
      Eine Ausnahme mit Begruendung: der Marken-Schriftzug („fahrplan·südtirol")
      steht bewusst in px. Die Landing Page skaliert nicht mit der
      Schriftgroessen-Einstellung, die Auskunft schon — mit rem war die Marke in
      der App rund 12 % groesser als auf der Landing (20,7 statt 18,4 px,
      gemeldet 25.12.). Der Schriftzug ist kein Fliesstext, sondern die Marke,
      und soll auf beiden Seiten gleich gross stehen.
    */
    const erlaubt = ["BrandLink.tsx"];
    const offenders = ["app", "components"]
      .flatMap((ordner) => walk(join(root, ordner)))
      .filter((file) => /\.tsx$/.test(file))
      .filter((file) => !file.includes("__tests__"))
      .filter((file) => !erlaubt.some((name) => file.endsWith(name)))
      .filter((file) => /text-\[\d+(?:\.\d+)?px\]/.test(readFileSync(file, "utf8")));
    expect(offenders).toEqual([]);
  });

  test("die drei Stufen: 100 / 112,5 / 125 Prozent", () => {
    /*
      Am 16.12. eine Stufe hoeher: was vorher "normal" war (16 px), ist jetzt
      "klein"; "normal" waechst auf 18 px, "gross" auf 20 px. Ohne Wahl gilt
      "normal" (Boot-Skript).
    */
    const stufe = (name: string) => {
      const block = new RegExp(`html\\[data-text-size="${name}"\\]\\s*\\{([^}]*)\\}`).exec(css);
      expect(block, `${name} fehlt in globals.css`).not.toBeNull();
      const font = /font-size:\s*([^;]+);/.exec(block![1]);
      expect(font, `${name} ohne font-size`).not.toBeNull();
      return font![1].trim();
    };
    expect(stufe("small")).toBe("100%");
    expect(stufe("normal")).toBe("112.5%");
    expect(stufe("large")).toBe("125%");
  });
});
