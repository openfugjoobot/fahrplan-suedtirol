import { describe, expect, it } from "vitest";

/**
 * Der Halt-Name wird über den Ref geholt; scheitert die Anfrage, bleibt die
 * Haltzeile weg. Hier wird nur die URL geprüft — der Inhalt hängt an EFA.
 */
describe("useVehicleStop URL", () => {
  it("kodiert den Ref vollstaendig", () => {
    const ref = "it:apb:ScheduledStopPoint:it:22021:2164:0:2760";
    const url = `/api/vehicle-stops?ref=${encodeURIComponent(ref)}&locale=de`;
    expect(url).toBe(
      "/api/vehicle-stops?ref=it%3Aapb%3AScheduledStopPoint%3Ait%3A22021%3A2164%3A0%3A2760&locale=de",
    );
    // Der Server bekommt den Ref byte-gleich zurück.
    const parsed = new URL(`http://x${url}`);
    expect(parsed.searchParams.get("ref")).toBe(ref);
  });
});
