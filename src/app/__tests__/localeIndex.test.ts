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
});
