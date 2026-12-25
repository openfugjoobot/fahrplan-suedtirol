import { test, expect, type Page } from "@playwright/test";
import { APP_PATH } from "./helpers/app";
import { warteAufKarte } from "./helpers/map";

/**
 * Die Kamera faehrt — sie springt nicht.
 *
 * Anlass (25.12., gebaute Karte): das Einpassen von Verbindungen und
 * Haltestellen sprang ans Ziel, waehrend die nativen Knoepfe (Standort, Zoom)
 * ruhig fuhren. Ursache war `maxDuration` in der Kamera: MapLibre setzt bei
 * `duration > maxDuration` die Dauer auf 0 — ein Deckel ist das nicht, sondern
 * ein Sprung-Schalter. Dazu kam eine eigene Ease-in-out-Kurve, die erst spaet
 * in Bewegung kommt.
 *
 * Der Test misst an der echten WebGL-Karte (`window.__map`), weil die
 * Unit-Tests MapLibre mocken und genau diesen Fehler nicht sehen konnten: mit
 * `maxDuration` war die Dauer 0, es gab also KEINEN bewegten Frame. Eine echte
 * Fahrt hat viele — in dieser Umgebung (headless WebGL) kommen die Frames
 * unregelmaessig, deshalb zaehlen wir bewegte Frames und die Dauer, nicht den
 * groessten Einzelschritt.
 */

declare global {
  interface Window {
    __zoomFrames?: Array<{ t: number; zoom: number; moving: boolean }>;
    __zoomFlight?: { started: boolean; ended: boolean };
  }
}

/** So viele bewegte Frames muss eine Fahrt mindestens haben (Sprung: 0). */
const MIN_MOVING_FRAMES = 3;
/** Und so lange muss sie mindestens unterwegs sein (Sprung: ~0 ms). */
const MIN_FLIGHT_MS = 300;

/**
 * Fokus ueber die App (derselbe Weg wie ein Tipp auf eine Haltestelle):
 * `map.centerOn` reicht die Absicht an den Kamera-Controller weiter.
 *
 * Bewusst kein Suchlauf: der Test haengt sonst an der Antwortzeit des echten
 * EFA und nicht an der Kamera.
 */
async function fokusMitAufzeichnung(
  page: Page,
  ziel: { lat: number; lon: number; zoom: number },
): Promise<void> {
  await page.evaluate((target) => {
    const map = (window as unknown as {
      __map?: {
        jumpTo: (options: { center: [number, number]; zoom: number }) => void;
        getZoom: () => number;
        isMoving: () => boolean;
        centerOn?: (next: { lat: number; lon: number; zoom: number }) => void;
      };
    }).__map;
    if (!map) throw new Error("Karte fehlt");

    // Startpunkt festlegen, damit die Strecke reproduzierbar ist.
    map.jumpTo({ center: [11.35, 46.5], zoom: 13 });

    window.__zoomFrames = [];
    window.__zoomFlight = { started: false, ended: false };
    const start = performance.now();
    const sample = () => {
      const moving = map.isMoving();
      if (moving) window.__zoomFlight!.started = true;
      window.__zoomFrames?.push({
        t: Math.round(performance.now() - start),
        zoom: map.getZoom(),
        moving,
      });
      /*
        Aufhoeren, wenn die Fahrt vorbei ist — nicht nach einer festen Zeit:
        headless-WebGL liefert unregelmaessig Frames, eine feste Grenze
        schneidet die Fahrt sonst mitten im Flug ab (gemessen 25.12.).
      */
      if (window.__zoomFlight!.started && !moving) {
        window.__zoomFlight!.ended = true;
        return;
      }
      if (performance.now() - start < 20_000) requestAnimationFrame(sample);
      else window.__zoomFlight!.ended = true;
    };
    requestAnimationFrame(sample);

    map.centerOn?.(target);
  }, ziel);

  await page.waitForFunction(() => window.__zoomFlight?.ended === true, undefined, {
    timeout: 25_000,
  });
}

test("Kamerafahrt laeuft in Frames statt zu springen", async ({ page }) => {
  await page.goto(APP_PATH, { waitUntil: "domcontentloaded" });
  await warteAufKarte(page);

  // z13 -> z15: genau der Fall, der mit `maxDuration` sofort ans Ziel sprang.
  await fokusMitAufzeichnung(page, { lat: 46.671, lon: 11.159, zoom: 15 });

  const frames = await page.evaluate(() => window.__zoomFrames ?? []);
  expect(frames.length, "keine Frames aufgezeichnet").toBeGreaterThan(MIN_MOVING_FRAMES);

  /*
    Der Kern: MapLibre meldet `isMoving` nur waehrend einer Animation. Mit
    `maxDuration` sprang die Kamera in einem einzigen Frame ans Ziel — es gab
    keinen bewegten Frame.
  */
  const bewegt = frames.filter((f) => f.moving);
  expect(
    bewegt.length,
    `keine Fahrt, sondern ein Sprung: ${JSON.stringify(frames.slice(0, 6))}`,
  ).toBeGreaterThanOrEqual(MIN_MOVING_FRAMES);

  const letzterBewegter = bewegt[bewegt.length - 1];
  expect(letzterBewegter.t, "Fahrt war zu kurz fuer eine Animation").toBeGreaterThan(MIN_FLIGHT_MS);

  // Und angekommen: die Fahrt landet auf der gewuenschten Stufe.
  const letzte = frames[frames.length - 1];
  expect(letzte.zoom).toBeCloseTo(15, 1);
});
