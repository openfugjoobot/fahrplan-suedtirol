import { describe, expect, test } from "vitest";
import { BoundsCache, boundsKey } from "../boundsCache";
import type { MapStop } from "../toMapStops";

function stop(id: string, lat = 46.5, lon = 11.35): MapStop {
  return { id, name: `Halt ${id}`, place: "Bozen", lat, lon };
}

const a = { minLat: 46.46, minLon: 11.3, maxLat: 46.53, maxLon: 11.42 };

describe("boundsKey", () => {
  test("rundet auf vier Nachkommastellen — kleine Nicks treffen denselben Eintrag", () => {
    const b = { minLat: 46.46001, minLon: 11.30002, maxLat: 46.53004, maxLon: 11.42001 };
    expect(boundsKey(b)).toBe(boundsKey(a));
  });

  test("Sprache gehoert zum Schluessel, sonst kaemen deutsche Namen bei italienischer Anfrage", () => {
    expect(boundsKey(a, "de")).not.toBe(boundsKey(a, "it"));
  });
});

describe("BoundsCache", () => {
  test("gibt den zuletzt geladenen Ausschnitt zurueck", () => {
    const cache = new BoundsCache(3);
    cache.set(boundsKey(a), [stop("1")]);
    expect(cache.get(boundsKey(a))?.map((s) => s.id)).toEqual(["1"]);
  });

  test("unbekannter Ausschnitt ist null", () => {
    const cache = new BoundsCache(3);
    expect(cache.get("irgendwas")).toBeNull();
  });

  test("haelt hoechstens `limit` Eintraege und vergisst den aeltesten", () => {
    const cache = new BoundsCache(2);
    cache.set("a", [stop("a")]);
    cache.set("b", [stop("b")]);
    cache.set("c", [stop("c")]);
    expect(cache.get("a")).toBeNull();
    expect(cache.get("b")).not.toBeNull();
    expect(cache.get("c")).not.toBeNull();
  });

  test("erneutes Setzen eines Schluessels macht ihn wieder jung", () => {
    const cache = new BoundsCache(2);
    cache.set("a", [stop("a")]);
    cache.set("b", [stop("b")]);
    cache.set("a", [stop("a")]);
    cache.set("c", [stop("c")]);
    expect(cache.get("b")).toBeNull();
    expect(cache.get("a")).not.toBeNull();
  });

  test("abgelaufene Eintraege werden nicht mehr geliefert", () => {
    const cache = new BoundsCache(3, 0);
    cache.set("a", [stop("a")]);
    expect(cache.get("a")).toBeNull();
  });
});
