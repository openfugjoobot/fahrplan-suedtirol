import { describe, expect, it } from "vitest";
import type { Stop } from "@/domain/stop";
import { shareUrl } from "@/components/results/shareUrl";
import { departuresShareUrl } from "@/components/results/shareUrl";
import { parseDeepLink } from "../deepLink";

/**
 * Der Link wird an einer Stelle gebaut (`shareUrl`) und an einer anderen
 * gelesen (`parseDeepLink`). Vorher las der Leser nur `modes` — `routeType`,
 * `maxChanges`, `walkingSpeed` und die Barrierefreiheits-Schalter kamen an und
 * wurden nie angewendet: wer eine Suche mit „keine Treppen" teilte, oeffnete
 * beim Empfaenger eine Suche ohne den Filter. Diese Tests bauen den Link mit
 * `shareUrl` und lesen ihn hier wieder ein; sie koennen deshalb nicht mehr
 * auseinanderlaufen.
 */

const bozen: Stop = {
  id: "66000468",
  name: "Bozen, Busbahnhof",
  place: "Bozen",
  coords: "11.358386,46.496637",
};
const meran: Stop = {
  id: "66000210",
  name: "Meran, Bahnhof",
  place: "Meran",
  coords: "11.159,46.671",
};

/** Query-Teil eines gebauten Links. */
const query = (url: string) => new URL(url).search;

describe("parseDeepLink: geteilte Verbindung", () => {
  it("liest die Suche so, wie shareUrl sie schreibt", () => {
    const url = shareUrl({
      base: "https://example.test/de/fahrplan",
      from: bozen,
      to: meran,
      date: "2026-12-22",
      time: "07:30",
      arrival: false,
    });
    const link = parseDeepLink(query(url));

    expect(link).toMatchObject({
      kind: "connection",
      value: {
        from: { id: "66000468", name: "Bozen, Busbahnhof", place: "Bozen" },
        to: { id: "66000210", name: "Meran, Bahnhof", place: "Meran" },
        date: "2026-12-22",
        time: "07:30",
        arrival: false,
      },
    });
  });

  it("nimmt die Filter mit — nicht nur die Verkehrsmittel", () => {
    const url = shareUrl({
      base: "https://example.test/de/fahrplan",
      from: bozen,
      to: meran,
      date: "2026-12-22",
      time: "07:30",
      arrival: true,
      options: {
        routeType: "leastinterchange",
        maxChanges: 1,
        walkingSpeed: "slow",
        noStairs: true,
        wheelchair: true,
        modes: ["train", "bus"],
      },
    });
    const link = parseDeepLink(query(url));

    expect(link?.kind).toBe("connection");
    if (link?.kind !== "connection") return;
    expect(link.value.arrival).toBe(true);
    expect(link.value.options).toMatchObject({
      routeType: "leastinterchange",
      maxChanges: 1,
      walkingSpeed: "slow",
      noStairs: true,
      wheelchair: true,
      modes: ["train", "bus"],
    });
  });

  it("laesst Standard-Optionen weg und erfindet keine", () => {
    const url = shareUrl({
      base: "https://example.test/de/fahrplan",
      from: bozen,
      to: meran,
      date: "2026-12-22",
      time: "07:30",
      arrival: false,
      options: { routeType: "leasttime", walkingSpeed: "normal", modes: ["train", "bus", "cable"] },
    });
    const link = parseDeepLink(query(url));
    if (link?.kind !== "connection") throw new Error("kein Link");

    expect(link.value.options.routeType).toBeUndefined();
    expect(link.value.options.walkingSpeed).toBeUndefined();
    expect(link.value.options.maxChanges).toBeUndefined();
  });

  it("fuellt Datum und Zeit aus der Fahrplan-Zeitzone, wenn der Link sie nicht hat", () => {
    const link = parseDeepLink(
      "?from=1&to=2&fromName=A&toName=B&fromCoord=11.3,46.4&toCoord=11.2,46.5",
    );
    if (link?.kind !== "connection") throw new Error("kein Link");
    expect(link.value.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(link.value.time).toMatch(/^\d{2}:\d{2}$/);
  });

  it("ignoriert einen Link ohne Namen oder Koordinaten", () => {
    // Aeltere Links hatten nur IDs; ein Endpunkt, der eine Haltestelle ueber
    // die ID aufloest, gibt es nicht.
    expect(parseDeepLink("?from=66000468&to=66000210")).toBeNull();
    expect(parseDeepLink("?from=1&to=2&fromName=A&toName=B&fromCoord=11.3,46.4")).toBeNull();
  });
});

describe("parseDeepLink: geteilte Abfahrten", () => {
  it("liest die Haltestelle so, wie departuresShareUrl sie schreibt", () => {
    const url = departuresShareUrl({ base: "https://example.test/de/fahrplan", stop: bozen });
    const link = parseDeepLink(query(url));

    expect(link).toMatchObject({
      kind: "stop",
      stop: { id: "66000468", name: "Bozen, Busbahnhof", place: "Bozen", coords: "11.358386,46.496637" },
    });
  });

  it("braucht die Koordinate — ohne sie kein Punkt auf der Karte", () => {
    expect(parseDeepLink("?stop=66000468&name=Bozen")).toBeNull();
  });

  it("gibt ohne Link nichts zurueck", () => {
    expect(parseDeepLink("")).toBeNull();
    expect(parseDeepLink("?locale=de")).toBeNull();
  });
});
