import { describe, expect, it, vi } from "vitest";

/**
 * Einstieg `/<locale>`: Website-Landing oder App-Auskunft?
 *
 * Die installierte App startet laut Manifest mit `?source=pwa`; dann geht es
 * direkt in die Fahrplanauskunft. Ohne den Parameter bleibt es die Landing
 * Page (Wunsch 12.11.: die PWA soll nicht die Landing Page öffnen).
 */
const redirect = vi.fn((ziel: string) => {
  throw Object.assign(new Error("redirect"), { ziel });
});

vi.mock("next/navigation", () => ({ redirect: (ziel: string) => redirect(ziel) }));

// Kein echter Kopf im Test: Standard ist ein normaler Browseraufruf.
const kopf: Record<string, string | null> = {};
vi.mock("next/headers", () => ({
  headers: async () => ({ get: (name: string) => kopf[name.toLowerCase()] ?? null }),
}));

const { default: LocaleIndex } = await import("@/app/[locale]/page");

async function zielFuer(locale: string, source?: string): Promise<string> {
  redirect.mockClear();
  try {
    await LocaleIndex({
      params: Promise.resolve({ locale }),
      searchParams: Promise.resolve(source ? { source } : {}),
    });
  } catch (fehler) {
    return (fehler as { ziel: string }).ziel;
  }
  return "";
}

describe("LocaleIndex", () => {
  it("schickt die installierte App in die Auskunft", () => {
    return expect(zielFuer("de", "pwa")).resolves.toBe("/de/fahrplan");
  });

  it("nimmt dabei die Sprache aus der Adresse", async () => {
    await expect(zielFuer("it", "pwa")).resolves.toBe("/it/orari");
    await expect(zielFuer("en", "pwa")).resolves.toBe("/en/timetable");
  });

  it("zeigt ohne PWA-Markierung die Landing Page", async () => {
    await expect(zielFuer("de")).resolves.toBe("/de/landing");
  });

  it("ignoriert fremde source-Werte", async () => {
    await expect(zielFuer("de", "bookmark")).resolves.toBe("/de/landing");
  });

  it("faellt bei unbekannter Sprache auf Englisch zurueck", async () => {
    await expect(zielFuer("xx", "pwa")).resolves.toBe("/en/timetable");
  });

  /*
    Der Start aus dem App-Icon: Chrome bietet mit `?source=pwa` in der
    `start_url` nur noch „Verknuepfung erstellen" an. Deshalb erkennt der
    Einstieg den App-Start an den Kopfzeilen — `Sec-Fetch-Site: none` ohne
    Referer.
  */
  it("erkennt den Start der installierten App an den Kopfzeilen", async () => {
    kopf["sec-fetch-site"] = "none";
    await expect(zielFuer("de")).resolves.toBe("/de/fahrplan");
    delete kopf["sec-fetch-site"];
  });

  it("bleibt Landing Page, wenn ein Referer mitkommt", async () => {
    kopf["sec-fetch-site"] = "none";
    kopf["referer"] = "https://example.com/";
    await expect(zielFuer("de")).resolves.toBe("/de/landing");
    delete kopf["sec-fetch-site"];
    delete kopf["referer"];
  });

  it("bleibt Landing Page bei einem normalen Tab-Aufruf", async () => {
    kopf["sec-fetch-site"] = "same-origin";
    await expect(zielFuer("de")).resolves.toBe("/de/landing");
    delete kopf["sec-fetch-site"];
  });
});
